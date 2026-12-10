'use strict';

const express = require('express');
const { requireAuth } = require('../middleware/require-auth');
const { wrap, fail } = require('../lib/errores');
const { listarMisiones } = require('../temporada/misiones/listar-misiones');
const { registrarProgreso } = require('../temporada/misiones/registrar-progreso');
const { registrarValorDistinto } = require('../temporada/misiones/registrar-valor-distinto');
const { reclamarMision } = require('../temporada/misiones/reclamar-mision');
const { MisionNoCompletadaError } = require('../temporada/misiones/errores');
const { SaldoInsuficienteError } = require('../temporada/wallet/errores');

const router = express.Router();

router.get('/temporada/:seasonId/misiones', requireAuth, wrap(async (req, res) => {
  const misiones = await listarMisiones(req.userId, req.params.seasonId);
  res.json({ misiones });
}));

// No recibe missionId: informa QUE TIPO de evento paso (objetivoTipo) y
// CUANTO -- el service decide a que mision(es) corresponde (M04/M05
// comparten 'stream_seconds', ver registrar-progreso.js). Solo lo llaman
// otros procesos del backend autenticados como el usuario cuyo progreso es
// (el bridge tiktok-tts -> servicio-cuentas), nunca directo desde la UI de
// la temporada con un valor arbitrario.
router.post('/temporada/:seasonId/progreso', requireAuth, wrap(async (req, res) => {
  const { objetivoTipo, delta } = req.body || {};
  if (!objetivoTipo || !Number.isInteger(delta) || delta <= 0) {
    return fail(res, 400, 'errors.invalidBody', 'Se requiere objetivoTipo y delta (entero positivo)');
  }
  const resultado = await registrarProgreso({ userId: req.userId, seasonId: req.params.seasonId, objetivoTipo, delta });
  res.json({ misiones: resultado });
}));

// Para misiones que cuentan valores DISTINTOS (M06: overlays diferentes
// usados), no una suma -- ver registrar-valor-distinto.js.
router.post('/temporada/:seasonId/progreso-distinto', requireAuth, wrap(async (req, res) => {
  const { objetivoTipo, valor } = req.body || {};
  if (!objetivoTipo || !valor) return fail(res, 400, 'errors.invalidBody', 'Se requiere objetivoTipo y valor');
  const resultado = await registrarValorDistinto({ userId: req.userId, seasonId: req.params.seasonId, objetivoTipo, valor });
  res.json({ misiones: resultado });
}));

router.post('/temporada/:seasonId/misiones/:missionId/reclamar', requireAuth, wrap(async (req, res) => {
  try {
    const resultado = await reclamarMision({ userId: req.userId, seasonId: req.params.seasonId, missionId: req.params.missionId });
    res.json(resultado);
  } catch (err) {
    if (err instanceof MisionNoCompletadaError) return fail(res, 409, 'errors.missionNotCompleted', err.message);
    if (err instanceof SaldoInsuficienteError) throw err; // no deberia pasar nunca en un credito, pero no lo silenciamos
    throw err;
  }
}));

module.exports = router;
