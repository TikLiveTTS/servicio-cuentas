'use strict';

const config = require('../../config');
const { catalogoCoins } = require('../../polar/catalogo-coins');
const { crearCheckout } = require('../../polar/crear-checkout');

class PaqueteNoDisponibleError extends Error {
  constructor(coins) {
    super(`Paquete de ${coins} coins sin configurar`);
    this.code = 'paquete_no_disponible';
  }
}

/** Checkout de Polar de un paquete de Coins. El usuario y la temporada viajan en metadata; el importe lo valida el webhook. */
async function crearCheckoutCoins({ userId, email, seasonId, coins }) {
  const paquete = catalogoCoins().find((p) => p.coins === coins);
  if (!config.polarApiKey || !paquete?.productId) throw new PaqueteNoDisponibleError(coins);
  return crearCheckout({
    productId: paquete.productId,
    customerEmail: email,
    externalCustomerId: userId,
    successUrl: `${config.publicUrl}/api/checkout/ok?tipo=coins&checkout_id={CHECKOUT_ID}`,
    metadata: { user_id: userId, season_id: seasonId, kind: 'season_coins', coins: String(coins) },
  });
}

module.exports = { crearCheckoutCoins, PaqueteNoDisponibleError };
