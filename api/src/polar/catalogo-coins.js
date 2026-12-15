'use strict';

const config = require('../config');

// El PRECIO lo fija el servidor, nunca el cliente ni el producto de Polar: una orden solo acredita si pago exactamente esto.
const PAQUETES = [
  { coins: 850, cents: 300, productId: () => config.polarProductIdCoins850 },
  { coins: 1250, cents: 400, productId: () => config.polarProductIdCoins1250 },
  { coins: 1550, cents: 500, productId: () => config.polarProductIdCoins1550 },
  { coins: 1950, cents: 600, productId: () => config.polarProductIdCoins1950 },
];
const MONEDA = 'usd';

/** Paquetes con su id de producto de Polar actual (''= sin configurar). */
const catalogoCoins = () => PAQUETES.map((p) => ({ coins: p.coins, cents: p.cents, productId: p.productId() }));

module.exports = { catalogoCoins, MONEDA };
