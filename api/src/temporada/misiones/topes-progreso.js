'use strict';

const { ProgresoInvalidoError } = require('./errores');

// Maximo que UNA llamada puede sumar, por tipo de evento. Los sensores de
// tiktok-tts reportan +60 s por minuto y +1 por evento; el resto del margen es
// holgura. Tipo fuera de la tabla = rechazado (no existe mision que lo use).
const TOPE_POR_LLAMADA = {
  stream_seconds: 120,
  multistream: 1,
  canciones_chat: 1,
  follow_tiktok: 1,
  sub_youtube: 1,
  join_discord: 1,
  tts_leidos: 20,
};
const HOLGURA_SEGUNDOS = 10; // jitter de red/timer entre dos ticks
// Eventos de a +1 que solo ocurren con un directo en curso: exigen un latido de stream_seconds (1/min) reciente.
const TIPOS_CON_DIRECTO = new Set(['tts_leidos', 'canciones_chat']);
const VENTANA_DIRECTO_SEGUNDOS = 180;

async function exigirDirectoEnCurso(client, userId, seasonId) {
  const { rows } = await client.query(
    `SELECT EXTRACT(EPOCH FROM clock_timestamp() - last_tick) AS segundos FROM stream_heartbeat WHERE user_id = $1 AND season_id = $2`,
    [userId, seasonId]
  );
  if (!rows[0] || Number(rows[0].segundos) > VENTANA_DIRECTO_SEGUNDOS) throw new ProgresoInvalidoError('sin_directo_en_curso');
}

// Valida un reporte de progreso dentro de la transaccion de registrarProgreso.
// stream_seconds ademas no puede avanzar mas rapido que el reloj: delta <=
// segundos desde el ultimo avance. El advisory lock serializa dos reportes
// simultaneos del mismo usuario (sin el, N requests en paralelo pasarian todas
// el chequeo con el mismo "ultimo avance").
// ponytail: honor system para eventos de a +1 (canciones_chat...): el tope
// evita saltos grandes pero no N llamadas; verificarlos de verdad exige
// confirmacion del servidor de la plataforma.
async function validarProgreso(client, { userId, seasonId, objetivoTipo, delta }) {
  const tope = TOPE_POR_LLAMADA[objetivoTipo];
  if (!tope) throw new ProgresoInvalidoError('tipo_desconocido', objetivoTipo);
  if (delta > tope) throw new ProgresoInvalidoError('delta_excede_tope', `${delta} > ${tope}`);
  if (TIPOS_CON_DIRECTO.has(objetivoTipo)) return exigirDirectoEnCurso(client, userId, seasonId);
  if (objetivoTipo !== 'stream_seconds') return;

  await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`progreso:${userId}:${seasonId}:${objetivoTipo}`]);
  const { rows } = await client.query(
    `SELECT EXTRACT(EPOCH FROM clock_timestamp() - MAX(mp.updated_at)) AS segundos
       FROM mission_progress mp
       JOIN missions m ON m.id = mp.mission_id AND m.season_id = mp.season_id
      WHERE mp.user_id = $1 AND mp.season_id = $2 AND m.objetivo_tipo = $3`,
    [userId, seasonId, objetivoTipo]
  );
  const transcurridos = rows[0].segundos;
  if (transcurridos !== null && delta > Number(transcurridos) + HOLGURA_SEGUNDOS) {
    throw new ProgresoInvalidoError('mas_rapido_que_tiempo_real', `${delta}s en ${Math.round(transcurridos)}s`);
  }
}

module.exports = { validarProgreso, TOPE_POR_LLAMADA, VENTANA_DIRECTO_SEGUNDOS };
