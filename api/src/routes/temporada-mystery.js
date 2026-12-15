'use strict';

const express = require('express');
const { requireAuth } = require('../middleware/require-auth');
const { makeRateLimit } = require('../middleware/rate-limit');
const { fail } = require('../lib/errores');
const { wrapTemporada } = require('../temporada/wrap-temporada');
const { abrirBola } = require('../temporada/mystery/abrir-bola');
const { listarInventario } = require('../temporada/inventario/listar-inventario');

const router = express.Router();
const limitarDinero = makeRateLimit({ max: 20, windowMs: 60 * 1000, keyFn: (req) => req.userId });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Sin requireEventoActivo a proposito: las bolas se pueden abrir despues del
// evento (decision por defecto, pendiente de aprobacion).
router.post('/temporada/:seasonId/mystery/open', requireAuth, limitarDinero, wrapTemporada(async (req, res) => {
  const ballId = req.body?.ballId;
  if (typeof ballId !== 'string' || !UUID.test(ballId)) return fail(res, 400, 'errors.invalidBody', 'Se requiere ballId');
  res.json(await abrirBola({ userId: req.userId, seasonId: req.params.seasonId, ballId }));
}));

router.get('/temporada/:seasonId/inventory', requireAuth, wrapTemporada(async (req, res) => {
  res.json(await listarInventario(req.userId, req.params.seasonId));
}));

module.exports = router;
