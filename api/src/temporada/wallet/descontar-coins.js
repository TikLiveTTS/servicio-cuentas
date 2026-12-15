'use strict';

const { transaction } = require('../../db');
const { descontarCoinsTx } = require('./descontar-coins-tx');
const { buscarMovimientoPorClave } = require('./buscar-movimiento-por-clave');

/**
 * Resta `cantidad` coins de la wallet de `userId` en `seasonId`. Nunca deja
 * el saldo negativo; si no alcanza, tira SaldoInsuficienteError sin tocar nada.
 * Idempotente por `idempotencyKey`, mismo contrato que acreditarCoins.
 * Para descontar dentro de una transaccion mayor usar descontarCoinsTx.
 *
 * @returns {Promise<{movementId: string, balance: number, duplicado: boolean}>}
 * @throws {SaldoInsuficienteError}
 */
async function descontarCoins(args) {
  try {
    return await transaction((client) => descontarCoinsTx(client, args));
  } catch (err) {
    if (err.code === '23505') {
      const previo = await buscarMovimientoPorClave(args.idempotencyKey);
      if (previo) return previo;
    }
    throw err;
  }
}

module.exports = { descontarCoins };
