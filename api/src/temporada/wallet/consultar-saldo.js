'use strict';

const { query } = require('../../db');

/** Saldo actual. 0 si el usuario todavia no tuvo ningun movimiento en esta season. */
async function consultarSaldo(userId, seasonId) {
  const { rows } = await query(
    `SELECT balance FROM wallets WHERE user_id = $1 AND season_id = $2`,
    [userId, seasonId]
  );
  return rows[0]?.balance ?? 0;
}

module.exports = { consultarSaldo };
