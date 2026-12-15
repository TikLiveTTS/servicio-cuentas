'use strict';

const { sortearContenido } = require('./sortear-contenido');

/** Crea la bola con el contenido YA fijado; se revela al abrirla. */
async function otorgarBola(client, { userId, seasonId, spinId, configVersion, mystery, azar }) {
  const { categoria, variante } = sortearContenido(mystery, azar);
  const { rows } = await client.query(
    `INSERT INTO season_mystery_balls (user_id, season_id, spin_id, config_version, categoria, variante)
     VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
    [userId, seasonId, spinId, configVersion, categoria, variante]
  );
  return rows[0].id;
}

module.exports = { otorgarBola };
