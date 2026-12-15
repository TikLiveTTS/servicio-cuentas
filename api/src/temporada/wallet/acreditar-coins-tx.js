'use strict';

/**
 * Suma `cantidad` coins DENTRO de una transaccion ya abierta (`client`). Para
 * operaciones compuestas (ruleta, tienda) donde el credito debe quedar
 * atomico con el resto. Idempotente por `idempotencyKey` (devuelve el
 * movimiento previo con `duplicado: true`). No captura el 23505 de una carrera:
 * eso lo resuelve quien abre la transaccion (acreditarCoins) o el bloqueo de
 * wallet que ya serializa al usuario (ver bloquear-wallet.js).
 *
 * @returns {Promise<{movementId: string, balance: number, duplicado: boolean}>}
 */
async function acreditarCoinsTx(client, { userId, seasonId, cantidad, origin, originRef = null, idempotencyKey }) {
  if (!(Number.isInteger(cantidad) && cantidad > 0)) {
    throw new Error('acreditarCoins: cantidad debe ser un entero positivo');
  }
  if (!idempotencyKey) throw new Error('acreditarCoins: idempotencyKey es obligatoria');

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
  // serializa dos UPDATE concurrentes sobre la misma fila (lock de fila).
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
}

module.exports = { acreditarCoinsTx };
