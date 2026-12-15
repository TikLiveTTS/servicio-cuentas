'use strict';

const { query } = require('../../db');

// Planes de pago que ya cubren cada beneficio (igual que en otorgar-beneficio.js).
const PLANES_QUE_CUBREN = { pro: ['pro'], sin_ads: ['pro', 'sin-promos'] };

/**
 * Un premio que espera a que termine la suscripcion de pago se corre si esta se renueva (o si cambia su fin): cada
 * premio SIN empezar (desde > now) conserva su duracion y se encadena tras el fin de la suscripcion y del ultimo premio
 * ya empezado. Idempotente; lo llama upsertSuscripcion, el unico punto por donde cambia current_period_end.
 * ponytail: un premio que ya corre no se pausa si el usuario contrata un plan despues; pausar exige guardar dias restantes.
 */
async function reacomodarPendientes(userId) {
  for (const [tipo, planes] of Object.entries(PLANES_QUE_CUBREN)) {
    await query(
      `WITH inicio AS (
         SELECT GREATEST(
           now(),
           COALESCE((SELECT MAX(hasta) FROM season_entitlements WHERE user_id = $1 AND tipo = $2 AND desde <= now()), now()),
           COALESCE((SELECT MAX(current_period_end) FROM subscriptions
                      WHERE user_id = $1 AND status IN ('active', 'canceled')
                        AND current_period_end > now() AND plan_id = ANY($3::text[])), now())
         ) AS t
       ), cola AS (
         SELECT id, hasta - desde AS dur,
                COALESCE(SUM(hasta - desde) OVER (ORDER BY desde, id ROWS BETWEEN UNBOUNDED PRECEDING AND 1 PRECEDING), interval '0') AS antes
           FROM season_entitlements WHERE user_id = $1 AND tipo = $2 AND desde > now()
       )
       UPDATE season_entitlements e SET desde = i.t + c.antes, hasta = i.t + c.antes + c.dur
         FROM cola c, inicio i WHERE e.id = c.id`,
      [userId, tipo, planes]
    );
  }
}

module.exports = { reacomodarPendientes };
