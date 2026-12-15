'use strict';

// Integracion REAL contra Postgres: topes de progreso y ventana del evento.
// Se salta sin POSTGRES_URL (igual que temporada-misiones.test.js).

const { test } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');

const saltar = !process.env.POSTGRES_URL;
let db, migrate, registrarProgreso, exigirEventoActivo, EventoInactivoError, ProgresoInvalidoError;
if (!saltar) {
  db = require('../src/db');
  migrate = require('../db/migrate').migrate;
  ({ registrarProgreso } = require('../src/temporada/misiones/registrar-progreso'));
  ({ exigirEventoActivo } = require('../src/temporada/evento/exigir-evento-activo'));
  ({ EventoInactivoError } = require('../src/temporada/evento/errores'));
  ({ ProgresoInvalidoError } = require('../src/temporada/misiones/errores'));
}

const SEASON = 'winter-2026';
let userId;
const progreso = (objetivoTipo, delta) => registrarProgreso({ userId, seasonId: SEASON, objetivoTipo, delta });

test('setup', { skip: saltar }, async () => {
  await migrate();
  const s = crypto.randomUUID();
  const { rows } = await db.query(
    `INSERT INTO users (email, password_hash, nombre) VALUES ($1, 'x', $2) RETURNING id`,
    [`seg-${s}@test.local`, `Seg Test ${s}`]
  );
  userId = rows[0].id;
});

test('un delta enorme se rechaza y no mueve el progreso', { skip: saltar }, async () => {
  await assert.rejects(progreso('stream_seconds', 99999999), ProgresoInvalidoError);
  await assert.rejects(progreso('canciones_chat', 15), ProgresoInvalidoError);
  await assert.rejects(progreso('tipo_inventado', 1), ProgresoInvalidoError);
  const { rows } = await db.query(`SELECT count(*)::int AS n FROM mission_progress WHERE user_id = $1`, [userId]);
  assert.equal(rows[0].n, 0);
});

test('stream_seconds no avanza mas rapido que el reloj, ni con llamadas en paralelo', { skip: saltar }, async () => {
  const r = await progreso('stream_seconds', 60); // primer reporte: solo aplica el tope por llamada
  assert.equal(r[0].progreso, 60);
  const intentos = await Promise.allSettled(Array.from({ length: 5 }, () => progreso('stream_seconds', 120)));
  assert.equal(intentos.filter((i) => i.status === 'fulfilled').length, 0);
});

test('un evento legitimo de +1 sigue funcionando', { skip: saltar }, async () => {
  const r = await progreso('multistream', 1);
  assert.equal(r[0].completadaAhora, true);
});

test('ventana del evento: activo ok; terminado, futuro, desactivado e inexistente se rechazan', { skip: saltar }, async () => {
  await exigirEventoActivo(SEASON);
  const crear = async (motivo, starts, ends, activa = true) => {
    const id = `t-${motivo}-${crypto.randomUUID().slice(0, 8)}`;
    await db.query(`INSERT INTO seasons (id, nombre, starts_at, ends_at, activa) VALUES ($1, 't', now() + $2::interval, now() + $3::interval, $4)`, [id, starts, ends, activa]);
    return id;
  };
  const casos = [
    ['terminado', await crear('terminado', '-2 days', '-1 day'), 'terminado'],
    ['no_empezo', await crear('futuro', '1 day', '2 days'), 'no_empezo'],
    ['desactivado', await crear('off', '-1 day', '1 day', false), 'desactivado'],
    ['no_existe', 'no-existe', 'no_existe'],
  ];
  for (const [, id, motivo] of casos) {
    await assert.rejects(exigirEventoActivo(id), (e) => e instanceof EventoInactivoError && e.motivo === motivo);
  }
});
