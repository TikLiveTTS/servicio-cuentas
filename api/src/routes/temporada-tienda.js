'use strict';

const express = require('express');
const { requireAuth } = require('../middleware/require-auth');
const { requireEventoActivo } = require('../middleware/require-evento-activo');
const { makeRateLimit } = require('../middleware/rate-limit');
const { fail } = require('../lib/errores');
const { wrapTemporada } = require('../temporada/wrap-temporada');
const { listarProductos } = require('../temporada/tienda/listar-productos');
const { comprarProducto } = require('../temporada/tienda/comprar-producto');
const { claveValida } = require('../temporada/clave-valida');

const router = express.Router();
const limitarDinero = makeRateLimit({ max: 20, windowMs: 60 * 1000, keyFn: (req) => req.userId });

router.get('/temporada/:seasonId/shop', requireAuth, wrapTemporada(async (req, res) => {
  res.json({ productos: await listarProductos(req.userId, req.params.seasonId) });
}));

// El precio sale de season_products: el cliente solo dice QUE producto.
router.post('/temporada/:seasonId/shop/buy', requireAuth, requireEventoActivo, limitarDinero, wrapTemporada(async (req, res) => {
  const { productId, idempotencyKey } = req.body || {};
  if (typeof productId !== 'string' || !productId || !claveValida(idempotencyKey)) {
    return fail(res, 400, 'errors.invalidBody', 'Se requiere productId e idempotencyKey');
  }
  res.json(await comprarProducto({ userId: req.userId, seasonId: req.params.seasonId, productId, idempotencyKey }));
}));

module.exports = router;
