'use strict';

// Solo lectura: nadie acredita/descuenta coins pegandole directo a esta ruta.
// acreditarCoins/descontarCoins (temporada/wallet/) los llaman unicamente
// otros servicios del backend (ruleta, misiones, tienda -- fases siguientes),
// nunca un handler que reciba el monto desde el body del cliente.

const express = require('express');
const { requireAuth } = require('../middleware/require-auth');
const { wrap } = require('../lib/errores');
const { consultarSaldo } = require('../temporada/wallet/consultar-saldo');
const { consultarMovimientos } = require('../temporada/wallet/consultar-movimientos');

const router = express.Router();

router.get('/temporada/:seasonId/wallet', requireAuth, wrap(async (req, res) => {
  const balance = await consultarSaldo(req.userId, req.params.seasonId);
  res.json({ seasonId: req.params.seasonId, balance });
}));

// `history` = alias de `wallet/movimientos` (nombre del contrato de Fran).
router.get(['/temporada/:seasonId/wallet/movimientos', '/temporada/:seasonId/history'], requireAuth, wrap(async (req, res) => {
  const movimientos = await consultarMovimientos(req.userId, req.params.seasonId, {
    limite: req.query.limite,
    antesDe: req.query.antesDe,
  });
  res.json({ movimientos });
}));

module.exports = router;
