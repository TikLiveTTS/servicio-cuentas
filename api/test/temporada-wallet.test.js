'use strict';

// Tests de integracion REALES contra Postgres (no se stubbean las queries,
// a diferencia del resto de la suite): lo que hay que probar aca son
// garantias que da la DB misma (CHECK balance >= 0, UNIQUE idempotency_key,
// serializacion de UPDATE concurrentes) -- mockear pg las dejaria sin probar
// nada. Usa la DB local de scripts/dev-local.sh (servicio_cuentas_local),
// NUNCA produccion. Si no hay .env.local (no se corrio dev-local.sh todavia)
// o Postgres no responde, se salta entero en vez de fallar.

const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const crypto = require('node:crypto');

const envLocal = path.join(__dirname, '..', '..', '.env.local');
if (fs.existsSync(envLocal) && !process.env.POSTGRES_URL) {
  for (const linea of fs.readFileSync(envLocal, 'utf8').split('\n')) {
    const m = linea.match(/^([A-Z_]+)=(.*)$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
  }
}

let saltar = !process.env.POSTGRES_URL;
let db, migrate, acreditarCoins, descontarCoins, consultarSaldo, consultarMovimientos, SaldoInsuficienteError;

if (!saltar) {
  db = require('../src/db');
  migrate = require('../db/migrate').migrate;
  ({ acreditarCoins } = require('../src/temporada/wallet/acreditar-coins'));
  ({ descontarCoins } = require('../src/temporada/wallet/descontar-coins'));
  ({ consultarSaldo } = require('../src/temporada/wallet/consultar-saldo'));
  ({ consultarMovimientos } = require('../src/temporada/wallet/consultar-movimientos'));
  ({ SaldoInsuficienteError } = require('../src/temporada/wallet/errores'));
}

const SEASON = 'winter-2026';
let userId;

test('setup: migrar y crear usuario de prueba', { skip: saltar && 'sin POSTGRES_URL / .env.local (corre scripts/dev-local.sh primero)' }, async () => {
  await db.pool.query('SELECT 1'); // si Postgres no responde, se cae con un fail claro en vez de un skip silencioso
  await migrate();
  const sufijo = crypto.randomUUID();
  const email = `wallet-test-${sufijo}@test.local`;
  const { rows } = await db.query(
    // nombre unico (users_nombre_unico_idx, case-insensitive): un valor fijo chocaria entre corridas.
    `INSERT INTO users (email, password_hash, nombre) VALUES ($1, 'x', $2) RETURNING id`,
    [email, `Wallet Test ${sufijo}`]
  );
  userId = rows[0].id;
});

test('acreditar: suma al saldo y crea el movimiento', { skip: saltar && 'Postgres no disponible' }, async () => {
  const r = await acreditarCoins({ userId, seasonId: SEASON, cantidad: 100, origin: 'test', idempotencyKey: `cred-${userId}-1` });
  assert.equal(r.balance, 100);
  assert.equal(r.duplicado, false);
  assert.equal(await consultarSaldo(userId, SEASON), 100);
});

test('descontar: resta si alcanza', { skip: saltar && 'Postgres no disponible' }, async () => {
  const r = await descontarCoins({ userId, seasonId: SEASON, cantidad: 30, origin: 'test', idempotencyKey: `deb-${userId}-1` });
  assert.equal(r.balance, 70);
  assert.equal(await consultarSaldo(userId, SEASON), 70);
});

test('saldo insuficiente: no descuenta nada y tira SaldoInsuficienteError', { skip: saltar && 'Postgres no disponible' }, async () => {
  await assert.rejects(
    () => descontarCoins({ userId, seasonId: SEASON, cantidad: 999999, origin: 'test', idempotencyKey: `deb-${userId}-insuf` }),
    SaldoInsuficienteError
  );
  assert.equal(await consultarSaldo(userId, SEASON), 70); // intacto
});

test('nunca queda negativo: descontar exactamente el saldo disponible lo deja en 0, nunca debajo', { skip: saltar && 'Postgres no disponible' }, async () => {
  const saldo = await consultarSaldo(userId, SEASON);
  const r = await descontarCoins({ userId, seasonId: SEASON, cantidad: saldo, origin: 'test', idempotencyKey: `deb-${userId}-exacto` });
  assert.equal(r.balance, 0);
  await assert.rejects(() => descontarCoins({ userId, seasonId: SEASON, cantidad: 1, origin: 'test', idempotencyKey: `deb-${userId}-exacto-2` }));
});

test('idempotencia: repetir la misma clave devuelve el mismo resultado sin aplicar el movimiento de nuevo', { skip: saltar && 'Postgres no disponible' }, async () => {
  const clave = `cred-${userId}-idem`;
  const a = await acreditarCoins({ userId, seasonId: SEASON, cantidad: 50, origin: 'test', idempotencyKey: clave });
  const b = await acreditarCoins({ userId, seasonId: SEASON, cantidad: 50, origin: 'test', idempotencyKey: clave });
  assert.equal(a.balance, b.balance);
  assert.equal(b.duplicado, true);
  assert.equal(a.movementId, b.movementId);
  // Si se hubiera aplicado 2 veces, el saldo tendria +100 en vez de +50.
  const saldo = await consultarSaldo(userId, SEASON);
  assert.equal(saldo, a.balance);
});

test('operaciones concurrentes: 20 creditos simultaneos de 10 cada uno suman exactamente 200, ninguno se pierde', { skip: saltar && 'Postgres no disponible' }, async () => {
  const antes = await consultarSaldo(userId, SEASON);
  const corridas = Array.from({ length: 20 }, (_, i) =>
    acreditarCoins({ userId, seasonId: SEASON, cantidad: 10, origin: 'test', idempotencyKey: `conc-${userId}-${i}` }));
  await Promise.all(corridas);
  assert.equal(await consultarSaldo(userId, SEASON), antes + 200);
});

test('carrera real: dos requests con la MISMA clave en simultaneo solo aplican una vez', { skip: saltar && 'Postgres no disponible' }, async () => {
  const antes = await consultarSaldo(userId, SEASON);
  const clave = `conc-misma-clave-${userId}`;
  const [a, b] = await Promise.all([
    acreditarCoins({ userId, seasonId: SEASON, cantidad: 77, origin: 'test', idempotencyKey: clave }),
    acreditarCoins({ userId, seasonId: SEASON, cantidad: 77, origin: 'test', idempotencyKey: clave }),
  ]);
  assert.equal(a.balance, b.balance);
  assert.equal(await consultarSaldo(userId, SEASON), antes + 77); // no 154
});

test('consultarMovimientos: mas reciente primero', { skip: saltar && 'Postgres no disponible' }, async () => {
  const movimientos = await consultarMovimientos(userId, SEASON, { limite: 5 });
  assert.ok(movimientos.length > 0);
  for (let i = 1; i < movimientos.length; i++) {
    assert.ok(new Date(movimientos[i - 1].created_at) >= new Date(movimientos[i].created_at));
  }
});

test('teardown: borra el usuario de prueba (CASCADE se lleva wallet/movimientos)', { skip: saltar && 'Postgres no disponible' }, async () => {
  await db.query('DELETE FROM users WHERE id = $1', [userId]);
  const { rows } = await db.query('SELECT 1 FROM wallet_movements WHERE user_id = $1', [userId]);
  assert.equal(rows.length, 0);
});
