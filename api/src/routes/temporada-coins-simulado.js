'use strict';

const express = require('express');
const { requireAuth } = require('../middleware/require-auth');
const { requireEventoActivo } = require('../middleware/require-evento-activo');
const { fail } = require('../lib/errores');
const { wrapTemporada } = require('../temporada/wrap-temporada');
const { claveValida } = require('../temporada/clave-valida');
const { comprarCoinsSimulado } = require('../temporada/pagos/comprar-coins-simulado');

const router = express.Router();

// Solo se monta con COINS_SIMULADOS=1 (ver index.js). En produccion esta ruta no existe (404).
router.post('/temporada/:seasonId/coins/simular', requireAuth, requireEventoActivo, wrapTemporada(async (req, res) => {
  const { monedas, idempotencyKey } = req.body || {};
  if (!Number.isInteger(monedas) || !claveValida(idempotencyKey)) return fail(res, 400, 'errors.invalidBody', 'Se requiere monedas e idempotencyKey');
  const { balance } = await comprarCoinsSimulado({ userId: req.userId, seasonId: req.params.seasonId, monedas, idempotencyKey });
  res.json({ balance });
}));

module.exports = router;
