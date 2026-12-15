'use strict';

const { acreditarCoinsTx } = require('../wallet/acreditar-coins-tx');

// Suscripciones pagadas que ya cubren cada beneficio: el premio empieza cuando
// terminan (Pro incluye "sin promos").
const PLANES_QUE_CUBREN = { pro: ['pro'], sin_ads: ['pro', 'sin-promos'] };

/**
 * Concede `meses` de Pro o Sin Ads. Cada premio (`premioId`) se concede UNA
 * sola vez por usuario (UNIQUE en la tabla): si ya lo tenia no se suma nada y
 * se compensa con `coinsDuplicado` Coins. El periodo nuevo empieza cuando
 * terminan el ultimo del mismo tipo Y la suscripcion pagada vigente que ya lo
 * cubre (o ahora, lo que sea mas tarde).
 * ponytail: si la suscripcion pagada se renueva, el premio se consume en
 * paralelo; hacerlo "diferido de verdad" exige calcular el plan efectivo por
 * dias restantes.
 * @param {'pro'|'sin_ads'} tipo
 * @returns {Promise<{otorgado: boolean, tipo: string, hasta?: Date, compensacion: number}>}
 */
async function otorgarBeneficio(client, { userId, seasonId, tipo, premioId, meses, origen, origenRef, coinsDuplicado, refCompensacion }) {
  const { rows } = await client.query(
    `INSERT INTO season_entitlements (user_id, season_id, tipo, premio_id, desde, hasta, origen, origen_ref)
     SELECT $1, $2, $3, $4, base.desde, base.desde + make_interval(months => $5), $6, $7
       FROM (SELECT GREATEST(
               now(),
               COALESCE((SELECT MAX(hasta) FROM season_entitlements WHERE user_id = $1 AND tipo = $3), now()),
               COALESCE((SELECT MAX(current_period_end) FROM subscriptions
                          WHERE user_id = $1 AND status IN ('active', 'canceled')
                            AND current_period_end > now() AND plan_id = ANY($8::text[])), now())
             ) AS desde) AS base
     ON CONFLICT (user_id, season_id, premio_id) DO NOTHING
     RETURNING hasta`,
    [userId, seasonId, tipo, premioId, meses, origen, origenRef, PLANES_QUE_CUBREN[tipo]]
  );
  if (rows[0]) return { otorgado: true, tipo, hasta: rows[0].hasta, compensacion: 0 };

  if (coinsDuplicado > 0) {
    await acreditarCoinsTx(client, {
      userId, seasonId, cantidad: coinsDuplicado, origin: 'duplicate_benefit', idempotencyKey: `duplicate_benefit:${refCompensacion}`,
    });
  }
  return { otorgado: false, tipo, compensacion: coinsDuplicado };
}

module.exports = { otorgarBeneficio };
