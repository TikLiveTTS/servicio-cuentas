'use strict';

const { transaction } = require('../../db');
const { acreditarCoinsTx } = require('./acreditar-coins-tx');
const { buscarMovimientoPorClave } = require('./buscar-movimiento-por-clave');

/**
 * Suma `cantidad` coins a la wallet de `userId` en `seasonId`. Idempotente por
 * `idempotencyKey`: un retry (red, doble clic) con la misma clave nunca
 * acredita dos veces, devuelve el resultado de la primera vez (`duplicado: true`).
 *
 * `origin` identifica QUIEN pidio el credito ('mission_claim'|'spin_prize'|
 * 'coin_order'|...); `originRef` es el id de esa fila origen, para auditoria.
 * Para acreditar dentro de una transaccion mayor usar acreditarCoinsTx.
 *
 * @returns {Promise<{movementId: string, balance: number, duplicado: boolean}>}
 */
async function acreditarCoins(args) {
  try {
    return await transaction((client) => acreditarCoinsTx(client, args));
  } catch (err) {
    // 23505 = unique_violation: otra request con la MISMA clave gano la carrera
    // y ya commiteo mientras esta transaccion estaba en vuelo.
    if (err.code === '23505') {
      const previo = await buscarMovimientoPorClave(args.idempotencyKey);
      if (previo) return previo;
    }
    throw err;
  }
}

module.exports = { acreditarCoins };
