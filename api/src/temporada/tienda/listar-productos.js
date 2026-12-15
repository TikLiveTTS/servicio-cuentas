'use strict';

const { query } = require('../../db');

/** Catalogo de la tienda con el precio del servidor y si el usuario ya lo tiene. */
async function listarProductos(userId, seasonId) {
  const { rows } = await query(
    `SELECT p.id, p.tipo, p.precio_coins, (i.item_id IS NOT NULL) AS poseido
       FROM season_products p
       LEFT JOIN season_inventory i ON i.season_id = p.season_id AND i.item_id = p.id AND i.user_id = $1
      WHERE p.season_id = $2 AND p.activo
      ORDER BY p.precio_coins DESC`,
    [userId, seasonId]
  );
  return rows;
}

module.exports = { listarProductos };
