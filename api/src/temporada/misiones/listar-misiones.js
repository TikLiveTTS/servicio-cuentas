'use strict';

const { query } = require('../../db');

/** Las 9 misiones de la season con el progreso de ESE usuario (0 si nunca tuvo eventos). */
async function listarMisiones(userId, seasonId) {
  const { rows } = await query(
    `SELECT m.id, m.nombre, m.objetivo_tipo, m.objetivo_valor, m.recompensa, m.orden,
            COALESCE(mp.progreso, 0) AS progreso, mp.completada_at, mp.reclamada_at
       FROM missions m
       LEFT JOIN mission_progress mp
              ON mp.mission_id = m.id AND mp.season_id = m.season_id AND mp.user_id = $1
      WHERE m.season_id = $2
      ORDER BY m.orden`,
    [userId, seasonId]
  );
  return rows;
}

module.exports = { listarMisiones };
