'use strict';

const { query } = require('../../db');
const { acreditarCoins } = require('../wallet/acreditar-coins');
const { MisionNoCompletadaError } = require('./errores');

/**
 * Reclama la recompensa de una mision ya completada. Protegida contra
 * duplicados en dos capas:
 *  1. `idempotencyKey` deterministica (no la manda el cliente): un reclamo
 *     repetido de la MISMA mision siempre pisa la misma clave, asi que
 *     acreditarCoins (ya idempotente, ver Fase 2) nunca la acredita 2 veces
 *     aunque lleguen 2 reclamos en simultaneo.
 *  2. El UPDATE de mission_progress solo pisa `reclamada_at` si todavia
 *     estaba en NULL -- si pierde la carrera contra otro reclamo concurrente
 *     es un no-op (el dinero YA quedo bien resuelto por la capa 1).
 *
 * Por eso el credito va ANTES del UPDATE de mission_progress, no al reves:
 * si el proceso se cae entre medio, el proximo reclamo vuelve a pedir el
 * mismo credito (idempotente, no duplica) y SI alcanza a marcar reclamada_at.
 */
async function reclamarMision({ userId, seasonId, missionId }) {
  const { rows } = await query(
    `SELECT mp.completada_at, mp.reclamada_at, mp.movement_id, m.recompensa
       FROM mission_progress mp
       JOIN missions m ON m.id = mp.mission_id AND m.season_id = mp.season_id
      WHERE mp.user_id = $1 AND mp.mission_id = $2 AND mp.season_id = $3`,
    [userId, missionId, seasonId]
  );
  const fila = rows[0];
  if (!fila || !fila.completada_at) throw new MisionNoCompletadaError(missionId);

  if (fila.reclamada_at) {
    const { rows: mov } = await query(`SELECT balance_after FROM wallet_movements WHERE id = $1`, [fila.movement_id]);
    return { balance: mov[0]?.balance_after ?? null, recompensa: fila.recompensa, movementId: fila.movement_id, duplicado: true };
  }

  const idempotencyKey = `mission_claim:${userId}:${seasonId}:${missionId}`;
  const credito = await acreditarCoins({
    userId, seasonId, cantidad: fila.recompensa, origin: 'mission_claim', originRef: null, idempotencyKey,
  });

  await query(
    `UPDATE mission_progress SET reclamada_at = now(), movement_id = $1
      WHERE user_id = $2 AND mission_id = $3 AND season_id = $4 AND reclamada_at IS NULL`,
    [credito.movementId, userId, missionId, seasonId]
  );

  return { balance: credito.balance, recompensa: fila.recompensa, movementId: credito.movementId, duplicado: credito.duplicado };
}

module.exports = { reclamarMision };
