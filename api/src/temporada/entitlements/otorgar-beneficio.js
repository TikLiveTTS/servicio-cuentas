'use strict';

/**
 * Concede `meses` de Pro o Sin Ads. El periodo nuevo empieza donde termina el
 * ultimo del mismo tipo (si sigue vigente) o ahora: los premios se acumulan.
 * Es independiente de una suscripcion pagada: el plan efectivo es el mejor de
 * ambos (ver queries/estado-cuenta.js).
 * @param {'pro'|'sin_ads'} tipo
 * @returns {Promise<{tipo: string, desde: Date, hasta: Date}>}
 */
async function otorgarBeneficio(client, { userId, seasonId, tipo, meses, origen, origenRef = null }) {
  const { rows } = await client.query(
    `INSERT INTO season_entitlements (user_id, season_id, tipo, desde, hasta, origen, origen_ref)
     SELECT $1, $2, $3, base.desde, base.desde + make_interval(months => $4), $5, $6
       FROM (SELECT GREATEST(now(), COALESCE(MAX(hasta), now())) AS desde
               FROM season_entitlements WHERE user_id = $1 AND tipo = $3) AS base
     RETURNING tipo, desde, hasta`,
    [userId, seasonId, tipo, meses, origen, origenRef]
  );
  return rows[0];
}

module.exports = { otorgarBeneficio };
