'use strict';

const { transaction } = require('../../db');
const { buscarMovimientoPorClave } = require('./buscar-movimiento-por-clave');

/**
 * Suma `cantidad` coins a la wallet de `userId` en `seasonId`. Idempotente por
 * `idempotencyKey`: un retry (red, doble clic) con la misma clave nunca
 * acredita dos veces, devuelve el resultado de la primera vez (`duplicado: true`).
 *
 * `origin` identifica QUIEN pidio el credito ('mission_claim'|'spin_prize'|
 * 'coin_order'|...); `originRef` es el id de esa fila origen, para auditoria.
 *
 * @returns {Promise<{movementId: string, balance: number, duplicado: boolean}>}
 */
async function acreditarCoins({ userId, seasonId, cantidad, origin, originRef = null, idempotencyKey }) {
  if (!(Number.isInteger(cantidad) && cantidad > 0)) {
    throw new Error('acreditarCoins: cantidad debe ser un entero positivo');
  }
  if (!idempotencyKey) throw new Error('acreditarCoins: idempotencyKey es obligatoria');

  try {
    return await transaction(async (client) => {
      const existente = await client.query(
        `SELECT id, balance_after FROM wallet_movements WHERE idempotency_key = $1`,
        [idempotencyKey]
      );
      if (existente.rows[0]) {
        return { movementId: existente.rows[0].id, balance: existente.rows[0].balance_after, duplicado: true };
      }

      // Primer movimiento de este user+season: crea la fila en 0 antes de sumarle.
      await client.query(
        `INSERT INTO wallets (user_id, season_id, balance) VALUES ($1, $2, 0)
         ON CONFLICT (user_id, season_id) DO NOTHING`,
        [userId, seasonId]
      );

      // UPDATE ... SET balance = balance + $cantidad es atomico por fila: Postgres
      // serializa automaticamente dos UPDATE concurrentes sobre la misma fila
      // (lock de fila), ninguno lee un balance "viejo" del otro.
      const { rows } = await client.query(
        `UPDATE wallets SET balance = balance + $3, updated_at = now()
          WHERE user_id = $1 AND season_id = $2
        RETURNING balance`,
        [userId, seasonId, cantidad]
      );
      const balance = rows[0].balance;

      const mov = await client.query(
        `INSERT INTO wallet_movements (user_id, season_id, delta, balance_after, origin, origin_ref, idempotency_key)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         RETURNING id`,
        [userId, seasonId, cantidad, balance, origin, originRef, idempotencyKey]
      );

      return { movementId: mov.rows[0].id, balance, duplicado: false };
    });
  } catch (err) {
    // 23505 = unique_violation: otra request con la MISMA clave ganó la carrera
    // y ya commiteo mientras esta transaccion estaba en vuelo.
    if (err.code === '23505') {
      const previo = await buscarMovimientoPorClave(idempotencyKey);
      if (previo) return previo;
    }
    throw err;
  }
}

module.exports = { acreditarCoins };
