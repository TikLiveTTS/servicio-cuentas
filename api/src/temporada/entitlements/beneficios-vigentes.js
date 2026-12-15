'use strict';

const { query } = require('../../db');

/** Tipos de beneficio de temporada activos AHORA ('pro', 'sin_ads'). */
async function beneficiosVigentes(userId) {
  const { rows } = await query(
    `SELECT DISTINCT tipo FROM season_entitlements WHERE user_id = $1 AND desde <= now() AND hasta > now()`,
    [userId]
  );
  return new Set(rows.map((r) => r.tipo));
}

module.exports = { beneficiosVigentes };
