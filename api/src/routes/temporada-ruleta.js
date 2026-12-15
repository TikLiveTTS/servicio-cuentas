'use strict';

const express = require('express');
const { requireAuth } = require('../middleware/require-auth');
const { requireEventoActivo } = require('../middleware/require-evento-activo');
const { makeRateLimit } = require('../middleware/rate-limit');
const { fail } = require('../lib/errores');
const { wrapTemporada } = require('../temporada/wrap-temporada');
const { girar } = require('../temporada/ruleta/girar');
const { consultarEstado } = require('../temporada/evento/consultar-estado');
const { claveValida } = require('../temporada/clave-valida');

const router = express.Router();
const limitarDinero = makeRateLimit({ max: 20, windowMs: 60 * 1000, keyFn: (req) => req.userId });

// Estado del evento + probabilidades vigentes + si queda tirada gratis. Sin
// requireEventoActivo: se puede consultar fuera de la ventana.
router.get('/temporada/:seasonId/status', requireAuth, wrapTemporada(async (req, res) => {
  const estado = await consultarEstado(req.userId, req.params.seasonId);
  if (!estado) return fail(res, 404, 'errors.notFound', 'Evento no encontrado');
  res.json(estado);
}));

// El resultado lo decide el servidor; el cliente solo manda una clave de idempotencia por intento.
router.post('/temporada/:seasonId/spin', requireAuth, requireEventoActivo, limitarDinero, wrapTemporada(async (req, res) => {
  const idempotencyKey = req.body?.idempotencyKey;
  if (!claveValida(idempotencyKey)) return fail(res, 400, 'errors.invalidBody', 'Se requiere idempotencyKey (8-100 caracteres: letras, numeros, - y _)');
  res.json(await girar({ userId: req.userId, seasonId: req.params.seasonId, idempotencyKey }));
}));

module.exports = router;
