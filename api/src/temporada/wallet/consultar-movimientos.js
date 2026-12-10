'use strict';

const { query } = require('../../db');

const LIMITE_MAX = 100;

/** Historial mas reciente primero, paginado por cursor (created_at del ultimo visto). */
async function consultarMovimientos(userId, seasonId, { limite = 20, antesDe = null } = {}) {
  const tope = Math.min(Math.max(Number(limite) || 20, 1), LIMITE_MAX);
  const params = [userId, seasonId];
  let filtroCursor = '';
  if (antesDe) {
    params.push(antesDe);
    filtroCursor = `AND created_at < $${params.length}`;
  }
  params.push(tope);

  const { rows } = await query(
    `SELECT id, delta, balance_after, origin, origin_ref, created_at
       FROM wallet_movements
      WHERE user_id = $1 AND season_id = $2 ${filtroCursor}
      ORDER BY created_at DESC
      LIMIT $${params.length}`,
    params
  );
  return rows;
}

module.exports = { consultarMovimientos };
