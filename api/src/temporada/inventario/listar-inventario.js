'use strict';

const { query } = require('../../db');

/** Lo que el usuario posee: items, beneficios vigentes y bolas sin abrir. */
async function listarInventario(userId, seasonId) {
  const [items, beneficios, bolas] = await Promise.all([
    query(`SELECT item_id, tipo, origen, created_at FROM season_inventory
            WHERE user_id = $1 AND season_id = $2 ORDER BY created_at`, [userId, seasonId]),
    query(`SELECT tipo, desde, hasta FROM season_entitlements
            WHERE user_id = $1 AND hasta > now() ORDER BY hasta`, [userId]),
    query(`SELECT id, created_at FROM season_mystery_balls
            WHERE user_id = $1 AND season_id = $2 AND abierta_at IS NULL ORDER BY created_at`, [userId, seasonId]),
  ]);
  return { items: items.rows, beneficios: beneficios.rows, bolasSinAbrir: bolas.rows };
}

module.exports = { listarInventario };
