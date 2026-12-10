'use strict';

const { transaction } = require('../../db');

/**
 * Para misiones que cuentan VALORES DISTINTOS vistos (M06: 3 overlays
 * diferentes), no una suma de eventos. `valor` identifica la cosa concreta
 * (ej. el id de la skin de overlay); si ya se habia visto antes para este
 * usuario+season+tipo, es no-op (ON CONFLICT DO NOTHING) y el progreso no
 * cambia. El progreso siempre es el COUNT(*) actual, nunca se resta.
 *
 * @returns {Promise<Array<{missionId: string, progreso: number, completadaAhora: boolean}>>}
 */
async function registrarValorDistinto({ userId, seasonId, objetivoTipo, valor }) {
  if (!valor) throw new Error('registrarValorDistinto: valor es obligatorio');

  return transaction(async (client) => {
    await client.query(
      `INSERT INTO distinct_progress (user_id, season_id, objetivo_tipo, valor)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (user_id, season_id, objetivo_tipo, valor) DO NOTHING`,
      [userId, seasonId, objetivoTipo, valor]
    );

    const { rows: cnt } = await client.query(
      `SELECT COUNT(*)::integer AS total FROM distinct_progress
        WHERE user_id = $1 AND season_id = $2 AND objetivo_tipo = $3`,
      [userId, seasonId, objetivoTipo]
    );
    const total = cnt[0].total;

    const { rows: misiones } = await client.query(
      `SELECT id, objetivo_valor FROM missions WHERE season_id = $1 AND objetivo_tipo = $2`,
      [seasonId, objetivoTipo]
    );

    const resultados = [];
    for (const { id: missionId, objetivo_valor: objetivo } of misiones) {
      await client.query(
        `INSERT INTO mission_progress (user_id, mission_id, season_id, progreso)
         VALUES ($1, $2, $3, 0)
         ON CONFLICT (user_id, mission_id, season_id) DO NOTHING`,
        [userId, missionId, seasonId]
      );

      const { rows: antes } = await client.query(
        `SELECT completada_at FROM mission_progress WHERE user_id = $1 AND mission_id = $2 AND season_id = $3`,
        [userId, missionId, seasonId]
      );
      const yaEstabaCompletada = !!antes[0]?.completada_at;

      const progreso = Math.min(total, objetivo);
      const { rows } = await client.query(
        `UPDATE mission_progress
            SET progreso = $4::integer,
                completada_at = COALESCE(completada_at, CASE WHEN $4::integer >= $5::integer THEN now() END),
                updated_at = now()
          WHERE user_id = $1 AND mission_id = $2 AND season_id = $3
        RETURNING progreso, completada_at`,
        [userId, missionId, seasonId, progreso, objetivo]
      );
      resultados.push({ missionId, progreso: rows[0].progreso, completadaAhora: !yaEstabaCompletada && !!rows[0].completada_at });
    }
    return resultados;
  });
}

module.exports = { registrarValorDistinto };
