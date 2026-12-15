'use strict';

const { transaction } = require('../../db');
const { validarProgreso } = require('./topes-progreso');

// Latido de directo (ver 023_winter_stream_heartbeat.sql): lo exigen tts_leidos y canciones_chat.
const marcarDirectoEnCurso = (client, userId, seasonId) => client.query(
  `INSERT INTO stream_heartbeat (user_id, season_id) VALUES ($1, $2)
   ON CONFLICT (user_id, season_id) DO UPDATE SET last_tick = now()`,
  [userId, seasonId]
);

/**
 * Suma `delta` al progreso de TODAS las misiones de `seasonId` cuyo
 * `objetivo_tipo` sea `objetivoTipo` (M04 y M05 comparten 'stream_seconds':
 * una sola señal de "+X segundos transmitidos" avanza las dos a la vez, tal
 * como pide el enunciado -- "al alcanzar 8 horas deben poder reclamarse
 * ambas"). El caller nunca apunta a un id de mision especifico, solo informa
 * QUE pasó (tipo de evento) y CUANTO.
 *
 * Nunca pasa de `objetivo_valor` (se clampea) y marca `completada_at` la
 * primera vez que lo alcanza, sin volver a tocarlo despues (COALESCE).
 *
 * @returns {Promise<Array<{missionId: string, progreso: number, completadaAhora: boolean}>>}
 */
// `sinTopes` es solo para llamadas internas/tests; la ruta HTTP nunca lo pasa.
async function registrarProgreso({ userId, seasonId, objetivoTipo, delta, sinTopes = false }) {
  if (!(Number.isInteger(delta) && delta > 0)) {
    throw new Error('registrarProgreso: delta debe ser un entero positivo');
  }

  return transaction(async (client) => {
    if (!sinTopes) await validarProgreso(client, { userId, seasonId, objetivoTipo, delta });
    if (objetivoTipo === 'stream_seconds') await marcarDirectoEnCurso(client, userId, seasonId);
    const { rows: misiones } = await client.query(
      `SELECT id, objetivo_valor FROM missions WHERE season_id = $1 AND objetivo_tipo = $2`,
      [seasonId, objetivoTipo]
    );
    if (!misiones.length) return [];

    const resultados = [];
    for (const { id: missionId, objetivo_valor: objetivo } of misiones) {
      await client.query(
        `INSERT INTO mission_progress (user_id, mission_id, season_id, progreso)
         VALUES ($1, $2, $3, 0)
         ON CONFLICT (user_id, mission_id, season_id) DO NOTHING`,
        [userId, missionId, seasonId]
      );

      const { rows } = await client.query(
        `UPDATE mission_progress
            SET progreso = LEAST(progreso + $4, $5),
                completada_at = COALESCE(completada_at, CASE WHEN progreso + $4 >= $5 THEN now() END),
                updated_at = now()
          WHERE user_id = $1 AND mission_id = $2 AND season_id = $3
            AND completada_at IS NULL
        RETURNING progreso, completada_at`,
        [userId, missionId, seasonId, delta, objetivo]
      );

      if (rows[0]) {
        resultados.push({ missionId, progreso: rows[0].progreso, completadaAhora: !!rows[0].completada_at });
      } else {
        // Ya estaba completada antes de este evento: progreso no se mueve mas (clampeado).
        const { rows: actual } = await client.query(
          `SELECT progreso FROM mission_progress WHERE user_id = $1 AND mission_id = $2 AND season_id = $3`,
          [userId, missionId, seasonId]
        );
        resultados.push({ missionId, progreso: actual[0].progreso, completadaAhora: false });
      }
    }
    return resultados;
  });
}

module.exports = { registrarProgreso };
