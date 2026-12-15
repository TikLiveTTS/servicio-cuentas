'use strict';

// Integracion REAL contra Postgres, mismo criterio que temporada-wallet.test.js:
// lo que hay que probar aca (M04/M05 comparten contador, reclamo idempotente,
// reclamo sin completar) son garantias de la DB + el service, no de un mock.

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

const saltar = !process.env.POSTGRES_URL;
let db, migrate, registrarProgreso, registrarValorDistinto, reclamarMision, listarMisiones, consultarSaldo, MisionNoCompletadaError;

if (!saltar) {
  db = require('../src/db');
  migrate = require('../db/migrate').migrate;
  ({ registrarProgreso } = require('../src/temporada/misiones/registrar-progreso'));
  ({ registrarValorDistinto } = require('../src/temporada/misiones/registrar-valor-distinto'));
  ({ reclamarMision } = require('../src/temporada/misiones/reclamar-mision'));
  ({ listarMisiones } = require('../src/temporada/misiones/listar-misiones'));
  ({ consultarSaldo } = require('../src/temporada/wallet/consultar-saldo'));
  ({ MisionNoCompletadaError } = require('../src/temporada/misiones/errores'));
}

const SEASON = 'winter-2026';
let userId;

test('setup: migrar y crear usuario de prueba', { skip: saltar && 'sin POSTGRES_URL / .env.local' }, async () => {
  await db.pool.query('SELECT 1');
  await migrate();
  const sufijo = crypto.randomUUID();
  const { rows } = await db.query(
    `INSERT INTO users (email, password_hash, nombre) VALUES ($1, 'x', $2) RETURNING id`,
    [`misiones-test-${sufijo}@test.local`, `Misiones Test ${sufijo}`]
  );
  userId = rows[0].id;
});

test('listarMisiones: las 9 aparecen con progreso 0 para un usuario nuevo', { skip: saltar }, async () => {
  const misiones = await listarMisiones(userId, SEASON);
  assert.equal(misiones.length, 9);
  assert.ok(misiones.every((m) => m.progreso === 0 && !m.completada_at));
});

test('M04/M05 comparten el contador stream_seconds: +14400s completa M04 pero no M05', { skip: saltar }, async () => {
  const r = await registrarProgreso({ userId, seasonId: SEASON, objetivoTipo: 'stream_seconds', delta: 14400, sinTopes: true });
  const m04 = r.find((x) => x.missionId === 'M04');
  const m05 = r.find((x) => x.missionId === 'M05');
  assert.equal(m04.completadaAhora, true);
  assert.equal(m04.progreso, 14400);
  assert.equal(m05.completadaAhora, false);
  assert.equal(m05.progreso, 14400);
});

test('seguir sumando stream_seconds completa tambien M05, sin re-completar M04', { skip: saltar }, async () => {
  const r = await registrarProgreso({ userId, seasonId: SEASON, objetivoTipo: 'stream_seconds', delta: 14400, sinTopes: true });
  const m04 = r.find((x) => x.missionId === 'M04');
  const m05 = r.find((x) => x.missionId === 'M05');
  assert.equal(m04.completadaAhora, false); // ya estaba completada, no se "re-completa"
  assert.equal(m04.progreso, 14400); // clampeado, nunca pasa su objetivo
  assert.equal(m05.completadaAhora, true);
  assert.equal(m05.progreso, 28800);
});

test('progreso nunca pasa el objetivo aunque el delta sea enorme', { skip: saltar }, async () => {
  const r = await registrarProgreso({ userId, seasonId: SEASON, objetivoTipo: 'canciones_chat', delta: 999, sinTopes: true });
  assert.equal(r[0].progreso, 15); // objetivo_valor de M09
});

test('reclamar sin estar completada: MisionNoCompletadaError, no acredita nada', { skip: saltar }, async () => {
  const antes = await consultarSaldo(userId, SEASON);
  await assert.rejects(
    () => reclamarMision({ userId, seasonId: SEASON, missionId: 'M01' }),
    MisionNoCompletadaError
  );
  assert.equal(await consultarSaldo(userId, SEASON), antes);
});

test('reclamar completada: acredita la recompensa exacta', { skip: saltar }, async () => {
  const antes = await consultarSaldo(userId, SEASON);
  const r = await reclamarMision({ userId, seasonId: SEASON, missionId: 'M04' });
  assert.equal(r.recompensa, 100);
  assert.equal(r.duplicado, false);
  assert.equal(await consultarSaldo(userId, SEASON), antes + 100);
});

test('reclamar de nuevo la misma mision: no duplica el credito', { skip: saltar }, async () => {
  const antes = await consultarSaldo(userId, SEASON);
  const r = await reclamarMision({ userId, seasonId: SEASON, missionId: 'M04' });
  assert.equal(r.duplicado, true);
  assert.equal(await consultarSaldo(userId, SEASON), antes); // sin cambios
});

test('reclamos concurrentes de la misma mision: solo se acredita una vez', { skip: saltar }, async () => {
  await registrarProgreso({ userId, seasonId: SEASON, objetivoTipo: 'stream_seconds', delta: 1, sinTopes: true }); // latido: hay directo
  await registrarProgreso({ userId, seasonId: SEASON, objetivoTipo: 'canciones_chat', delta: 1 }); // M09 ya completa de un test anterior
  const antes = await consultarSaldo(userId, SEASON);
  const [a, b] = await Promise.all([
    reclamarMision({ userId, seasonId: SEASON, missionId: 'M09' }),
    reclamarMision({ userId, seasonId: SEASON, missionId: 'M09' }),
  ]);
  assert.equal(a.movementId, b.movementId);
  assert.equal(await consultarSaldo(userId, SEASON), antes + 100); // M09 = 100, no 200
});

test('M06 (overlays distintos): repetir el MISMO valor no suma, 3 valores distintos completa', { skip: saltar }, async () => {
  let r = await registrarValorDistinto({ userId, seasonId: SEASON, objetivoTipo: 'overlays_distintos', valor: 'chat-neon' });
  assert.equal(r[0].progreso, 1);
  assert.equal(r[0].completadaAhora, false);

  r = await registrarValorDistinto({ userId, seasonId: SEASON, objetivoTipo: 'overlays_distintos', valor: 'chat-neon' }); // repetido
  assert.equal(r[0].progreso, 1); // no sube

  r = await registrarValorDistinto({ userId, seasonId: SEASON, objetivoTipo: 'overlays_distintos', valor: 'musica-vinilo' });
  assert.equal(r[0].progreso, 2);

  r = await registrarValorDistinto({ userId, seasonId: SEASON, objetivoTipo: 'overlays_distintos', valor: 'likes-fuego' });
  assert.equal(r[0].progreso, 3);
  assert.equal(r[0].completadaAhora, true); // M06 objetivo_valor = 3

  r = await registrarValorDistinto({ userId, seasonId: SEASON, objetivoTipo: 'overlays_distintos', valor: 'otro-mas' });
  assert.equal(r[0].progreso, 3); // clampeado, nunca pasa el objetivo
  assert.equal(r[0].completadaAhora, false); // ya estaba completada
});

test('tts_leidos y canciones_chat sin directo en curso (sin latido reciente) se rechazan', { skip: saltar }, async () => {
  const { rows } = await db.query(`INSERT INTO users (email, password_hash, nombre) VALUES ($1, 'x', 'Sin directo') RETURNING id`, [`sin-directo-${crypto.randomUUID()}@test.local`]);
  const sinDirecto = rows[0].id;
  await assert.rejects(registrarProgreso({ userId: sinDirecto, seasonId: SEASON, objetivoTipo: 'tts_leidos', delta: 20 }), { motivo: 'sin_directo_en_curso' });
  await registrarProgreso({ userId: sinDirecto, seasonId: SEASON, objetivoTipo: 'stream_seconds', delta: 1 }); // primer latido
  const r = await registrarProgreso({ userId: sinDirecto, seasonId: SEASON, objetivoTipo: 'tts_leidos', delta: 20 });
  assert.equal(r[0].progreso, 20);
  await db.query(`UPDATE stream_heartbeat SET last_tick = now() - interval '4 minutes' WHERE user_id = $1`, [sinDirecto]);
  await assert.rejects(registrarProgreso({ userId: sinDirecto, seasonId: SEASON, objetivoTipo: 'canciones_chat', delta: 1 }), { motivo: 'sin_directo_en_curso' });
  await db.query('DELETE FROM users WHERE id = $1', [sinDirecto]);
});

test('teardown: borra el usuario de prueba', { skip: saltar }, async () => {
  await db.query('DELETE FROM users WHERE id = $1', [userId]);
});
