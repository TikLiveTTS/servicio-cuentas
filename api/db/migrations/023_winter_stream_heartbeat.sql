-- 023_winter_stream_heartbeat.sql — ultimo "latido" de directo por usuario.
--
-- Lo escribe cada reporte valido de stream_seconds (1/min mientras la app tiene un canal conectado). Las misiones que
-- cuentan eventos de a +1 (tts_leidos, canciones_chat) solo se aceptan si hay un directo en curso, o sea, un latido
-- reciente: un cliente que llame directo a /progreso sin transmitir ya no las completa. No se saca de mission_progress
-- porque ahi updated_at deja de moverse cuando M04 y M05 se completan.

CREATE TABLE stream_heartbeat (
  user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  season_id  text NOT NULL REFERENCES seasons(id),
  last_tick  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, season_id)
);
