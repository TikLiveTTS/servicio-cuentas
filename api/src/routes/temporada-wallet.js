'use strict';

// Nadie acredita/descuenta coins a su antojo pegandole a esta ruta (solo la bienvenida, fija y una vez por usuario).
// acreditarCoins/descontarCoins (temporada/wallet/) los llaman unicamente
// otros servicios del backend (ruleta, misiones, tienda -- fases siguientes),
// nunca un handler que reciba el monto desde el body del cliente.

const express = require('express');
const { requireAuth } = require('../middleware/require-auth');
const { wrap } = require('../lib/errores');
const db = require('../db');
const { darBienvenida } = require('../temporada/wallet/dar-bienvenida');
const { consultarSaldo } = require('../temporada/wallet/consultar-saldo');
const { consultarMovimientos } = require('../temporada/wallet/consultar-movimientos');

const router = express.Router();

// Leer la wallet por primera vez en la temporada deja ya acreditadas las Coins de bienvenida (ver dar-bienvenida.js).
router.get('/temporada/:seasonId/wallet', requireAuth, wrap(async (req, res) => {
  await db.transaction((client) => darBienvenida(client, { userId: req.userId, seasonId: req.params.seasonId }));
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
