'use strict';

// Integracion REAL contra Postgres: ruleta, mystery, inventario, beneficios y
// tienda. El azar se inyecta (`azar`) solo para fijar premios; el sorteo real
// usa crypto.randomInt. Se salta sin POSTGRES_URL.

const { test } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');

const saltar = !process.env.POSTGRES_URL;
let db, migrate, girar, abrirBola, comprarProducto, acreditarCoins, consultarSaldo, estadoCuenta;
let validarConfig, ConfigInvalidaError, elegirPorPeso, azarSeguro, sumaPesos, cargarConfig, SaldoInsuficienteError, ProductoYaPoseidoError;
if (!saltar) {
  db = require('../src/db');
  migrate = require('../db/migrate').migrate;
  ({ girar } = require('../src/temporada/ruleta/girar'));
  ({ abrirBola } = require('../src/temporada/mystery/abrir-bola'));
  ({ comprarProducto } = require('../src/temporada/tienda/comprar-producto'));
  ({ acreditarCoins } = require('../src/temporada/wallet/acreditar-coins'));
  ({ consultarSaldo } = require('../src/temporada/wallet/consultar-saldo'));
  ({ estadoCuenta } = require('../src/queries/estado-cuenta'));
  ({ validarConfig } = require('../src/temporada/ruleta/validar-config'));
  ({ ConfigInvalidaError } = require('../src/temporada/ruleta/errores'));
  ({ elegirPorPeso, azarSeguro, sumaPesos } = require('../src/temporada/ruleta/sortear-ponderado'));
  ({ cargarConfig } = require('../src/temporada/ruleta/cargar-config'));
  ({ SaldoInsuficienteError } = require('../src/temporada/wallet/errores'));
  ({ ProductoYaPoseidoError } = require('../src/temporada/tienda/errores'));
}

const SEASON = 'winter-2026';
const clave = () => crypto.randomUUID();
// Azar fijo: la ruleta (suma 10000) cae en `roll`; los demas sorteos (bola, variante) en 1.
const siempre = (roll) => (max) => (max === 10000 ? roll : 1);
// Rolls de la config v1: coin_drop 1-1931, coin_boost -3476, jackpot -4249, mystery -9749, pro_monthly -9999, pro_yearly 10000.
const ROLL = { coin_drop: 1, mystery: 5000, pro_monthly: 9800, pro_yearly: 10000 };

// Lo mismo que hace GET /wallet: darBienvenida y leer el saldo.
const saldoWallet = async (userId) => {
  const { darBienvenida } = require('../src/temporada/wallet/dar-bienvenida');
  await db.transaction((c) => darBienvenida(c, { userId, seasonId: SEASON }));
  return consultarSaldo(userId, SEASON);
};
async function nuevoUsuario(coins = 0) {
  const s = crypto.randomUUID();
  const { rows } = await db.query(
    `INSERT INTO users (email, password_hash, nombre) VALUES ($1, 'x', $2) RETURNING id`,
    [`ruleta-${s}@test.local`, `Ruleta Test ${s}`]
  );
  const userId = rows[0].id;
  if (coins) await acreditarCoins({ userId, seasonId: SEASON, cantidad: coins, origin: 'test', idempotencyKey: `seed-${s}` });
  return userId;
}
const spin = (userId, azar, key = clave()) => girar({ userId, seasonId: SEASON, idempotencyKey: key, azar });
const contar = async (tabla, userId) => (await db.query(`SELECT count(*)::int AS n FROM ${tabla} WHERE user_id = $1`, [userId])).rows[0].n;

test('setup', { skip: saltar }, async () => { await migrate(); });

test('la config sembrada es valida y los pesos suman 10000', { skip: saltar }, async () => {
  const { version, config } = await cargarConfig(db, SEASON);
  assert.equal(version, 2);
  assert.equal(sumaPesos(config.rewards), 10000);
});

test('validarConfig rechaza pesos que no suman 10000 y variantes sin items', { skip: saltar }, async () => {
  const { config } = await cargarConfig(db, SEASON);
  const roto = structuredClone(config); roto.rewards[0].weight += 1;
  assert.throws(() => validarConfig(roto), ConfigInvalidaError);
  const sinItems = structuredClone(config); sinItems.mystery_ball.items.meme.pop();
  assert.throws(() => validarConfig(sinItems), ConfigInvalidaError);
});

test('elegirPorPeso respeta los rangos inclusivos del doc', { skip: saltar }, async () => {
  const { config } = await cargarConfig(db, SEASON);
  const id = (roll) => elegirPorPeso(config.rewards, roll).id;
  assert.deepEqual(
    [1, 1931, 1932, 3476, 3477, 4249, 4250, 9749, 9750, 9999, 10000].map(id),
    ['coin_drop', 'coin_drop', 'coin_boost', 'coin_boost', 'coin_jackpot', 'coin_jackpot', 'mystery_ball', 'mystery_ball', 'pro_monthly', 'pro_monthly', 'pro_yearly']
  );
});

test('100k tiradas con el CSPRNG real se parecen a los pesos del doc', { skip: saltar }, async () => {
  const { config } = await cargarConfig(db, SEASON);
  const total = sumaPesos(config.rewards), N = 100000, cuenta = {};
  for (let i = 0; i < N; i++) { const id = elegirPorPeso(config.rewards, azarSeguro(total)).id; cuenta[id] = (cuenta[id] || 0) + 1; }
  for (const r of config.rewards.filter((x) => x.weight >= 250)) {
    assert.ok(Math.abs(cuenta[r.id] / N - r.weight / total) < 0.01, `${r.id}: ${cuenta[r.id] / N} vs ${r.weight / total}`);
  }
});

test('el usuario nuevo recibe 200 Coins de bienvenida al leer su wallet y su primera tirada las gasta como cualquier otra', { skip: saltar }, async () => {
  const u = await nuevoUsuario(0);
  assert.equal(await saldoWallet(u), 200, 'las ve en la wallet desde el primer momento');
  assert.equal(await saldoWallet(u), 200, 'leer otra vez no las duplica');
  const r1 = await spin(u, siempre(ROLL.mystery));
  assert.deepEqual([r1.gratis, r1.costo, r1.balance], [false, 200, 0]);
  await assert.rejects(spin(u, siempre(ROLL.mystery)), SaldoInsuficienteError);
  assert.equal(await contar('season_spins', u), 1); // la rechazada no dejo rastro
  assert.equal(await saldoWallet(u), 0, 'tras girar no se vuelven a dar');
});

test('quien llega directo a girar tambien parte de sus 200; quien ya jugo antes no recibe la bienvenida', { skip: saltar }, async () => {
  const nuevo = await nuevoUsuario(0);
  assert.equal((await spin(nuevo, siempre(ROLL.mystery))).balance, 0);
  const { darBienvenida } = require('../src/temporada/wallet/dar-bienvenida');
  const veterano = await nuevoUsuario(0);
  await db.query(`INSERT INTO season_spins (user_id, season_id, config_version, costo, gratis, roll, premio_id, resultado, idempotency_key) VALUES ($1, $2, 1, 0, true, 1, 'coin_drop', '{}', $3)`, [veterano, SEASON, `v-${clave()}`]);
  assert.equal(await db.transaction((c) => darBienvenida(c, { userId: veterano, seasonId: SEASON })), false);
});

test('premio en coins: se descuenta el costo y se acredita el premio', { skip: saltar }, async () => {
  const u = await nuevoUsuario(0);
  await spin(u, siempre(ROLL.mystery)); // gasta la gratis
  await acreditarCoins({ userId: u, seasonId: SEASON, cantidad: 200, origin: 'test', idempotencyKey: clave() });
  const r = await spin(u, siempre(ROLL.coin_drop));
  assert.deepEqual(r.premio, { id: 'coin_drop', amount: 50 });
  assert.equal(r.balance, 50); // 200 - 200 + 50
});

test('misma idempotencyKey: mismo resultado, una sola tirada, un solo cobro', { skip: saltar }, async () => {
  const u = await nuevoUsuario(400);
  await spin(u, siempre(ROLL.mystery)); // gratis
  const key = clave();
  const a = await spin(u, siempre(ROLL.mystery), key);
  const b = await spin(u, siempre(ROLL.coin_drop), key); // el azar distinto no importa: es reintento
  assert.equal(b.repetida, true); assert.equal(b.spinId, a.spinId); assert.equal(b.premio.id, 'mystery_ball');
  assert.equal(await consultarSaldo(u, SEASON), 200);
  assert.equal(await contar('season_spins', u), 2);
});

test('20 tiradas en paralelo con claves distintas: saldo nunca negativo, ni una de mas', { skip: saltar }, async () => {
  const u = await nuevoUsuario(1000); // 1000 + 200 de bienvenida = 6 tiradas de 200
  const res = await Promise.allSettled(Array.from({ length: 20 }, () => spin(u, siempre(ROLL.mystery))));
  assert.equal(res.filter((r) => r.status === 'fulfilled').length, 6);
  assert.ok(res.filter((r) => r.status === 'rejected').every((r) => r.reason instanceof SaldoInsuficienteError));
  assert.equal(await consultarSaldo(u, SEASON), 0);
  assert.equal(await contar('season_spins', u), 6);
});

test('10 tiradas en paralelo con LA MISMA clave: una sola tirada', { skip: saltar }, async () => {
  const u = await nuevoUsuario(0);
  const key = clave();
  const res = await Promise.all(Array.from({ length: 10 }, () => spin(u, siempre(ROLL.mystery), key)));
  assert.equal(new Set(res.map((r) => r.spinId)).size, 1);
  assert.equal(await contar('season_spins', u), 1);
  assert.equal(await contar('season_mystery_balls', u), 1);
});

test('Pro mensual y anual dan plan pro y se acumulan', { skip: saltar }, async () => {
  const u = await nuevoUsuario(0);
  assert.equal((await estadoCuenta(u)).plan, 'free');
  await spin(u, siempre(ROLL.pro_monthly));
  assert.equal((await estadoCuenta(u)).plan, 'pro');
  const antes = (await db.query(`SELECT max(hasta) AS h FROM season_entitlements WHERE user_id = $1`, [u])).rows[0].h;
  await acreditarCoins({ userId: u, seasonId: SEASON, cantidad: 200, origin: 'test', idempotencyKey: clave() });
  await spin(u, siempre(ROLL.pro_yearly));
  const despues = (await db.query(`SELECT max(hasta) AS h FROM season_entitlements WHERE user_id = $1`, [u])).rows[0].h;
  assert.ok(despues - antes > 360 * 24 * 3600 * 1000, 'el anual empieza donde termina el mensual');
});

async function bolaConContenido(userId, categoria, variante) {
  const { rows } = await db.query(
    `INSERT INTO season_mystery_balls (user_id, season_id, config_version, categoria, variante) VALUES ($1, $2, 1, $3, $4) RETURNING id`,
    [userId, SEASON, categoria, variante]
  );
  return rows[0].id;
}
const abrir = (u, ballId) => abrirBola({ userId: u, seasonId: SEASON, ballId });

test('abrir bola: wallpaper al inventario; repetido compensa 50 coins; reabrir no entrega dos veces', { skip: saltar }, async () => {
  const u = await nuevoUsuario(0);
  const b1 = await bolaConContenido(u, 'wallpaper', 2);
  const r1 = await abrir(u, b1);
  assert.deepEqual([r1.categoria, r1.itemId, r1.duplicado, r1.balance], ['wallpaper', 'wallpaper_2', false, 0]);
  const reabierta = await abrir(u, b1);
  assert.equal(reabierta.yaAbierta, true); assert.equal(reabierta.balance, 0);
  const r2 = await abrir(u, await bolaConContenido(u, 'wallpaper', 2));
  assert.deepEqual([r2.duplicado, r2.compensacion, r2.balance], [true, 50, 50]);
  assert.equal((await db.query(`SELECT count(*)::int AS n FROM season_inventory WHERE user_id = $1`, [u])).rows[0].n, 1);
});

test('abrir en paralelo la misma bola entrega una sola vez', { skip: saltar }, async () => {
  const u = await nuevoUsuario(0);
  const b = await bolaConContenido(u, 'wallpaper', 1);
  await Promise.all(Array.from({ length: 5 }, () => abrir(u, b)));
  assert.equal(await consultarSaldo(u, SEASON), 0);
});

test('bola Sin Ads concede el entitlement sin-promos; bola ajena no se puede abrir', { skip: saltar }, async () => {
  const u = await nuevoUsuario(0), otro = await nuevoUsuario(0);
  const b = await bolaConContenido(u, 'no_ads', null);
  await assert.rejects(abrir(otro, b), { code: 'bola_no_encontrada' });
  const r = await abrir(u, b);
  assert.equal(r.beneficio.tipo, 'sin_ads');
  const estado = await estadoCuenta(u);
  assert.equal(estado.plan, 'free'); assert.ok(estado.entitlements.includes('sin-promos'));
});

test('el contenido de la bola queda fijado al otorgarla (no cambia al abrir)', { skip: saltar }, async () => {
  const u = await nuevoUsuario(0);
  const r = await spin(u, (max) => (max === 10000 ? ROLL.mystery : 1)); // contenido: primer premio de la bola (meme) variante 1
  const { rows } = await db.query(`SELECT categoria, variante FROM season_mystery_balls WHERE id = $1`, [r.bolaId]);
  assert.deepEqual(rows[0], { categoria: 'meme', variante: 1 });
  assert.equal((await abrir(u, r.bolaId)).itemId, 'meme_01');
});

test('tienda: compra descuenta el precio del servidor; sin saldo no pasa; no se compra dos veces', { skip: saltar }, async () => {
  const u = await nuevoUsuario(1100);
  const compra = (productId, idempotencyKey = clave()) => comprarProducto({ userId: u, seasonId: SEASON, productId, idempotencyKey });
  await assert.rejects(compra('winter_chat'), SaldoInsuficienteError); // 1800 > 1100
  const r = await compra('winter_goals'); // 1000
  assert.deepEqual([r.productId, r.precio, r.balance], ['winter_goals', 1000, 100]);
  await assert.rejects(compra('winter_goals'), ProductoYaPoseidoError);
  await assert.rejects(compra('no_existe'), { code: 'producto_no_encontrado' });
  assert.equal(await consultarSaldo(u, SEASON), 100);
});

test('tienda: 5 compras en paralelo del mismo overlay cobran una sola vez', { skip: saltar }, async () => {
  const u = await nuevoUsuario(3000);
  const res = await Promise.allSettled(Array.from({ length: 5 }, () => comprarProducto({ userId: u, seasonId: SEASON, productId: 'winter_music', idempotencyKey: clave() })));
  assert.equal(res.filter((r) => r.status === 'fulfilled').length, 1);
  assert.ok(res.filter((r) => r.status === 'rejected').every((r) => r.reason instanceof ProductoYaPoseidoError));
  assert.equal(await consultarSaldo(u, SEASON), 1800);
});

test('tienda: reintento con la misma clave no cobra de nuevo', { skip: saltar }, async () => {
  const u = await nuevoUsuario(2000);
  const key = clave();
  const a = await comprarProducto({ userId: u, seasonId: SEASON, productId: 'winter_alerts', idempotencyKey: key });
  const b = await comprarProducto({ userId: u, seasonId: SEASON, productId: 'winter_alerts', idempotencyKey: key });
  assert.equal(b.duplicado, true); assert.equal(b.balance, a.balance); assert.equal(a.balance, 600);
});

const entitlements = async (u) => (await db.query(`SELECT premio_id FROM season_entitlements WHERE user_id = $1`, [u])).rows.map((r) => r.premio_id);

test('Pro mensual repetido: no se suma, se compensa con 200 coins; el anual es otro premio', { skip: saltar }, async () => {
  const u = await nuevoUsuario(400);
  const r1 = await spin(u, siempre(ROLL.pro_monthly)); // gratis
  assert.equal(r1.beneficio.tipo, 'pro'); assert.equal(r1.balance, 400);
  const r2 = await spin(u, siempre(ROLL.pro_monthly)); // cuesta 200, premio repetido paga 200
  assert.deepEqual([r2.duplicado, r2.compensacion, r2.balance], [true, 200, 400]);
  assert.deepEqual(await entitlements(u), ['pro_monthly']);
  await spin(u, siempre(ROLL.pro_yearly));
  assert.deepEqual((await entitlements(u)).sort(), ['pro_monthly', 'pro_yearly']);
  const r4 = await spin(u, siempre(ROLL.pro_yearly));
  assert.equal(r4.duplicado, true);
  assert.equal((await entitlements(u)).length, 2);
});

test('Sin Ads repetido: la segunda bola paga 200 coins y no extiende nada', { skip: saltar }, async () => {
  const u = await nuevoUsuario(0);
  const r1 = await abrir(u, await bolaConContenido(u, 'no_ads', null));
  const r2 = await abrir(u, await bolaConContenido(u, 'no_ads', null));
  assert.equal(r1.duplicado, false);
  assert.deepEqual([r2.duplicado, r2.compensacion, r2.balance], [true, 200, 200]);
  assert.deepEqual(await entitlements(u), ['no_ads']);
});

test('con suscripcion pagada activa, el premio Pro empieza cuando termina el periodo pagado', { skip: saltar }, async () => {
  const u = await nuevoUsuario(0);
  await db.query(`INSERT INTO subscriptions (user_id, plan_id, status, current_period_end) VALUES ($1, 'pro', 'active', now() + interval '10 days')`, [u]);
  await spin(u, siempre(ROLL.pro_monthly));
  const { rows } = await db.query(`SELECT desde, hasta FROM season_entitlements WHERE user_id = $1`, [u]);
  const dias = (rows[0].desde - Date.now()) / 86400000;
  assert.ok(dias > 9.9 && dias < 10.1, `desde en ${dias} dias`);
  assert.ok((rows[0].hasta - rows[0].desde) / 86400000 >= 28);
});

test('un plan sin-promos pagado NO retrasa el premio Pro (es una mejora)', { skip: saltar }, async () => {
  const u = await nuevoUsuario(0);
  await db.query(`INSERT INTO subscriptions (user_id, plan_id, status, current_period_end) VALUES ($1, 'sin-promos', 'active', now() + interval '10 days')`, [u]);
  await spin(u, siempre(ROLL.pro_monthly));
  const { rows } = await db.query(`SELECT desde FROM season_entitlements WHERE user_id = $1`, [u]);
  assert.ok(Math.abs(rows[0].desde - Date.now()) < 60000);
});

test('los memes no se repiten hasta haber salido los 5; luego empieza otra vuelta', { skip: saltar }, async () => {
  const u = await nuevoUsuario(3000);
  const variantes = [];
  for (let i = 0; i < 11; i++) {
    const r = await spin(u, siempre(ROLL.mystery)); // con azar fijo: siempre bola de meme, primera candidata
    variantes.push((await db.query(`SELECT variante FROM season_mystery_balls WHERE id = $1`, [r.bolaId])).rows[0].variante);
  }
  assert.deepEqual([...variantes.slice(0, 5)].sort(), [1, 2, 3, 4, 5], 'los 5 primeros son los 5 memes');
  assert.deepEqual([...variantes.slice(5, 10)].sort(), [1, 2, 3, 4, 5], 'la segunda vuelta tambien');
});

test('la bola con el azar real: nunca repite meme antes de agotarlos', { skip: saltar }, async () => {
  const u = await nuevoUsuario(0);
  const { config } = await cargarConfig(db, SEASON);
  const { elegirMeme } = require('../src/temporada/mystery/elegir-meme');
  const vistos = new Set();
  for (let i = 0; i < 5; i++) {
    const v = await db.transaction(async (client) => {
      const elegido = await elegirMeme(client, { userId: u, seasonId: SEASON, variantes: 5, azar: azarSeguro });
      await client.query(`INSERT INTO season_mystery_balls (user_id, season_id, config_version, categoria, variante) VALUES ($1, $2, 1, 'meme', $3)`, [u, SEASON, elegido]);
      return elegido;
    });
    assert.ok(!vistos.has(v), `meme ${v} repetido`);
    vistos.add(v);
  }
  assert.equal(config.mystery_ball.rewards.find((r) => r.id === 'no_ads').weight, 5);
});

test('compra simulada de coins: acredita el paquete, es idempotente y rechaza paquetes inventados', { skip: saltar }, async () => {
  const { comprarCoinsSimulado } = require('../src/temporada/pagos/comprar-coins-simulado');
  const u = await nuevoUsuario(0);
  const key = clave();
  const a = await comprarCoinsSimulado({ userId: u, seasonId: SEASON, monedas: 850, idempotencyKey: key });
  const b = await comprarCoinsSimulado({ userId: u, seasonId: SEASON, monedas: 850, idempotencyKey: key });
  assert.deepEqual([a.balance, b.balance, await consultarSaldo(u, SEASON)], [850, 850, 850]);
  await assert.rejects(comprarCoinsSimulado({ userId: u, seasonId: SEASON, monedas: 999999, idempotencyKey: clave() }), { code: 'paquete_invalido' });
});

test('si la suscripcion pagada se renueva, el premio Pro que esperaba se corre con ella', { skip: saltar }, async () => {
  const { upsertSuscripcion } = require('../src/queries/upsert-suscripcion');
  const u = await nuevoUsuario(0);
  const polarId = `sub_${clave()}`;
  const fin = (dias) => new Date(Date.now() + dias * 86400000);
  const sub = (dias) => upsertSuscripcion({ userId: u, polarSubscriptionId: polarId, status: 'active', currentPeriodEnd: fin(dias), planId: 'pro' });
  await sub(10);
  await spin(u, siempre(ROLL.pro_monthly));
  const leer = async () => (await db.query(`SELECT desde, hasta FROM season_entitlements WHERE user_id = $1`, [u])).rows[0];
  const antes = await leer();
  await sub(40); // renovacion: el periodo pagado ahora acaba en 40 dias
  const despues = await leer();
  assert.ok(Math.abs((despues.desde - Date.now()) / 86400000 - 40) < 0.1, 'empieza al terminar el nuevo periodo');
  assert.equal(despues.hasta - despues.desde, antes.hasta - antes.desde, 'conserva su duracion');
});

// --- Compra de Coins por Polar (pago unico) ---
function orden(userId, extra = {}) {
  return {
    id: `ord_${clave()}`, billing_reason: 'purchase', product_id: 'prod-coins-850', total_amount: 300, currency: 'usd',
    customer: { external_id: userId }, metadata: { season_id: SEASON, user_id: userId }, ...extra,
  };
}

test('order.paid acredita el paquete una sola vez; order.refunded lo revoca una sola vez', { skip: saltar }, async () => {
  process.env.POLAR_PRODUCT_ID_COINS_850 = 'prod-coins-850';
  const config = require('../src/config');
  config.polarProductIdCoins850 = 'prod-coins-850';
  const { procesarOrdenPagada, procesarOrdenReembolsada } = require('../src/temporada/pagos/procesar-orden');
  const u = await nuevoUsuario(0);
  const o = orden(u);
  assert.equal((await procesarOrdenPagada(o)).estado, 'acreditada');
  assert.equal((await procesarOrdenPagada(o)).estado, 'duplicada');
  assert.equal(await consultarSaldo(u, SEASON), 850);

  await spin(u, siempre(ROLL.coin_drop)); // 850 + 200 de bienvenida - 200 + 50 de premio
  assert.deepEqual([(await procesarOrdenReembolsada(o)).estado, (await procesarOrdenReembolsada(o)).estado], ['revocada', 'duplicada']);
  assert.equal(await consultarSaldo(u, SEASON), 50, 'quito las 850; queda el premio de la tirada');
});

test('order.paid no acredita con importe, moneda, producto o motivo equivocados', { skip: saltar }, async () => {
  const config = require('../src/config');
  config.polarProductIdCoins850 = 'prod-coins-850';
  const { procesarOrdenPagada } = require('../src/temporada/pagos/procesar-orden');
  const u = await nuevoUsuario(0);
  const casos = [
    [{ total_amount: 100 }, 'importe_no_coincide'],
    [{ currency: 'eur' }, 'importe_no_coincide'],
    [{ product_id: 'otro' }, 'producto_desconocido'],
    [{ billing_reason: 'subscription_cycle' }, 'no_es_compra'],
    [{ metadata: { user_id: u } }, 'sin_usuario_o_temporada'],
    [{ customer: { external_id: crypto.randomUUID() } }, 'usuario_o_temporada_inexistente'],
  ];
  for (const [cambio, motivo] of casos) assert.equal((await procesarOrdenPagada(orden(u, cambio))).motivo, motivo);
  assert.equal(await consultarSaldo(u, SEASON), 0);
});

test('el reembolso nunca deja la wallet en negativo: quita como mucho el saldo actual', { skip: saltar }, async () => {
  const config = require('../src/config');
  config.polarProductIdCoins850 = 'prod-coins-850';
  const { procesarOrdenPagada, procesarOrdenReembolsada } = require('../src/temporada/pagos/procesar-orden');
  const u = await nuevoUsuario(0);
  const o = orden(u);
  await procesarOrdenPagada(o);
  await db.query(`UPDATE wallets SET balance = 100 WHERE user_id = $1`, [u]); // simula coins ya gastadas
  assert.deepEqual(await procesarOrdenReembolsada(o), { estado: 'revocada', revocadas: 100 });
});
