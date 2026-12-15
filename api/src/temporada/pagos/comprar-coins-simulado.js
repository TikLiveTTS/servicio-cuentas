'use strict';

const { acreditarCoins } = require('../wallet/acreditar-coins');

// Paquetes del Coin Bank de la app. SOLO desarrollo (config.coinsSimulados): hasta que existan las compras reales por Polar,
// esto deja probar la economia completa sin cobrar. En produccion la ruta ni se monta.
const PAQUETES = new Set([850, 1250, 1550, 1950]);

class PaqueteInvalidoError extends Error {
  constructor(monedas) {
    super(`Paquete de ${monedas} monedas no existe`);
    this.code = 'paquete_invalido';
  }
}

/** Acredita un paquete sin cobrar. Idempotente por `idempotencyKey` (la clave del intento, del usuario). */
async function comprarCoinsSimulado({ userId, seasonId, monedas, idempotencyKey }) {
  if (!PAQUETES.has(monedas)) throw new PaqueteInvalidoError(monedas);
  return acreditarCoins({
    userId, seasonId, cantidad: monedas, origin: 'simulated_purchase', idempotencyKey: `sim_purchase:${userId}:${idempotencyKey}`,
  });
}

module.exports = { comprarCoinsSimulado, PaqueteInvalidoError };
