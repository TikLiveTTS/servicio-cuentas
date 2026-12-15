'use strict';

const { SaldoInsuficienteError } = require('./errores');

/**
 * Resta `cantidad` coins DENTRO de una transaccion ya abierta (`client`).
 * Nunca deja el saldo negativo (UPDATE solo si `balance >= cantidad`); si no
 * alcanza tira SaldoInsuficienteError sin tocar nada. Idempotente por
 * `idempotencyKey`. Mismo contrato que acreditarCoinsTx.
 *
 * @returns {Promise<{movementId: string, balance: number, duplicado: boolean}>}
 * @throws {SaldoInsuficienteError}
 */
async function descontarCoinsTx(client, { userId, seasonId, cantidad, origin, originRef = null, idempotencyKey }) {
  if (!(Number.isInteger(cantidad) && cantidad > 0)) {
    throw new Error('descontarCoins: cantidad debe ser un entero positivo');
  }
  if (!idempotencyKey) throw new Error('descontarCoins: idempotencyKey es obligatoria');

  const existente = await client.query(
    `SELECT id, balance_after FROM wallet_movements WHERE idempotency_key = $1`,
    [idempotencyKey]
  );
  if (existente.rows[0]) {
    return { movementId: existente.rows[0].id, balance: existente.rows[0].balance_after, duplicado: true };
  }

  const { rows } = await client.query(
    `UPDATE wallets SET balance = balance - $3, updated_at = now()
      WHERE user_id = $1 AND season_id = $2 AND balance >= $3
    RETURNING balance`,
    [userId, seasonId, cantidad]
  );
  if (!rows[0]) {
    const actual = await client.query(
      `SELECT balance FROM wallets WHERE user_id = $1 AND season_id = $2`,
      [userId, seasonId]
    );
    throw new SaldoInsuficienteError(actual.rows[0]?.balance ?? 0, cantidad);
  }
  const balance = rows[0].balance;

  const mov = await client.query(
    `INSERT INTO wallet_movements (user_id, season_id, delta, balance_after, origin, origin_ref, idempotency_key)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     RETURNING id`,
    [userId, seasonId, -cantidad, balance, origin, originRef, idempotencyKey]
  );
  return { movementId: mov.rows[0].id, balance, duplicado: false };
}

module.exports = { descontarCoinsTx };
