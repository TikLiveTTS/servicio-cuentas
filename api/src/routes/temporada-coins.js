'use strict';

const express = require('express');
const { requireAuth } = require('../middleware/require-auth');
const { requireEventoActivo } = require('../middleware/require-evento-activo');
const { makeRateLimit } = require('../middleware/rate-limit');
const { fail } = require('../lib/errores');
const { buscarUsuarioPorId } = require('../queries/buscar-usuario-por-id');
const { wrapTemporada } = require('../temporada/wrap-temporada');
const { crearCheckoutCoins, PaqueteNoDisponibleError } = require('../temporada/pagos/crear-checkout-coins');

const router = express.Router();
const limitar = makeRateLimit({ max: 10, windowMs: 60 * 1000, keyFn: (req) => req.userId });

// El cliente solo dice QUE paquete (850/1250/1550/1950); el precio y el producto salen del servidor.
router.post('/temporada/:seasonId/coins/checkout', requireAuth, requireEventoActivo, limitar, wrapTemporada(async (req, res) => {
  const { monedas } = req.body || {};
  if (!Number.isInteger(monedas)) return fail(res, 400, 'errors.invalidBody', 'Se requiere monedas');
  const user = await buscarUsuarioPorId(req.userId);
  if (!user) return fail(res, 401, 'errors.unauthorized', 'Usuario no encontrado');
  try {
    const { url } = await crearCheckoutCoins({ userId: user.id, email: user.email, seasonId: req.params.seasonId, coins: monedas });
    res.json({ url });
  } catch (err) {
    if (err instanceof PaqueteNoDisponibleError) return fail(res, 501, 'errors.notImplemented', 'Paquete no disponible');
    console.error('[coins] Polar fallo:', err.message);
    return fail(res, 502, 'errors.polarUnavailable', 'No se pudo iniciar el pago');
  }
}));

module.exports = router;
