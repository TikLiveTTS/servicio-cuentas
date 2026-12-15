'use strict';

/**
 * Crea la wallet si no existe y la bloquea (FOR UPDATE) hasta el fin de la
 * transaccion. Toda operacion compuesta (spin, compra, apertura) empieza aqui:
 * serializa al usuario, asi dos requests en paralelo (misma clave o no) se
 * ejecutan una tras otra y la segunda ve lo que dejo la primera.
 *
 * @returns {Promise<number>} saldo actual
 */
async function bloquearWallet(client, userId, seasonId) {
  await client.query(
    `INSERT INTO wallets (user_id, season_id, balance) VALUES ($1, $2, 0)
     ON CONFLICT (user_id, season_id) DO NOTHING`,
    [userId, seasonId]
  );
  const { rows } = await client.query(
    `SELECT balance FROM wallets WHERE user_id = $1 AND season_id = $2 FOR UPDATE`,
    [userId, seasonId]
  );
  return rows[0].balance;
}

module.exports = { bloquearWallet };
