'use strict';

/** Saldo actual leido dentro de una transaccion (0 si no hay wallet). */
async function saldoTx(client, userId, seasonId) {
  const { rows } = await client.query(
    `SELECT balance FROM wallets WHERE user_id = $1 AND season_id = $2`,
    [userId, seasonId]
  );
  return rows[0]?.balance ?? 0;
}

module.exports = { saldoTx };
