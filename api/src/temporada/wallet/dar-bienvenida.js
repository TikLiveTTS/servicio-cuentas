'use strict';

const { cargarConfig } = require('../ruleta/cargar-config');
const { bloquearWallet } = require('./bloquear-wallet');
const { acreditarCoinsTx } = require('./acreditar-coins-tx');

/**
 * Coins de bienvenida (`config.welcome_coins`) para quien entra por primera vez a la temporada: aparecen en su wallet y su
 * primera tirada las gasta como cualquier otra. Una sola vez por usuario (idempotencyKey), solo dentro de la ventana del
 * evento y solo si todavia no ha tirado (quien jugo antes de existir este bono ya tuvo su tirada gratis).
 * Se llama desde la lectura de la wallet y desde el giro, dentro de una transaccion.
 * @returns {Promise<boolean>} true si acaba de acreditarlas
 */
async function darBienvenida(client, { userId, seasonId }) {
  const { rows } = await client.query(
    `SELECT activa AND now() BETWEEN starts_at AND ends_at AS abierto FROM seasons WHERE id = $1`,
    [seasonId]
  );
  if (!rows[0]?.abierto) return false;
  const { config } = await cargarConfig(client, seasonId);
  if (!config.welcome_coins) return false;

  await bloquearWallet(client, userId, seasonId);
  const jugo = await client.query(`SELECT 1 FROM season_spins WHERE user_id = $1 AND season_id = $2 LIMIT 1`, [userId, seasonId]);
  if (jugo.rowCount) return false;
  const r = await acreditarCoinsTx(client, {
    userId, seasonId, cantidad: config.welcome_coins, origin: 'welcome_bonus', idempotencyKey: `welcome:${userId}:${seasonId}`,
  });
  return !r.duplicado;
}

module.exports = { darBienvenida };
