-- 016_winter_missions.sql — Fase 3 de Winter Season: las 9 misiones del Pase.
--
-- `missions` es catalogo (PK compuesta id+season_id: la misma M04 puede
-- existir con otro objetivo/recompensa en una temporada futura, sin pisar la
-- de esta). `mission_progress` es 1 fila por usuario+mision+season.
--
-- No toca ninguna tabla existente. Reversible (rollback/016_*.down.sql).

CREATE TABLE missions (
  id             text NOT NULL,
  season_id      text NOT NULL REFERENCES seasons(id),
  nombre         text NOT NULL,
  objetivo_tipo  text NOT NULL,     -- 'follow_tiktok'|'sub_youtube'|'join_discord'|'stream_seconds'|'overlays_distintos'|'multistream'|'tts_leidos'|'canciones_chat'
  objetivo_valor integer NOT NULL CHECK (objetivo_valor > 0),
  recompensa     integer NOT NULL CHECK (recompensa > 0),
  orden          integer NOT NULL,
  PRIMARY KEY (id, season_id)
);

CREATE TABLE mission_progress (
  user_id        uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  mission_id     text NOT NULL,
  season_id      text NOT NULL,
  progreso       integer NOT NULL DEFAULT 0,
  completada_at  timestamptz,       -- se puso sola cuando progreso llego al objetivo
  reclamada_at   timestamptz,       -- NULL = con derecho a reclamar y no reclamada todavia
  movement_id    uuid REFERENCES wallet_movements(id),
  updated_at     timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, mission_id, season_id),
  FOREIGN KEY (mission_id, season_id) REFERENCES missions(id, season_id)
);
-- Una reclamacion no puede quedar con movement_id vacio ni al reves.
ALTER TABLE mission_progress ADD CONSTRAINT mission_progress_reclamo_consistente
  CHECK ((reclamada_at IS NULL) = (movement_id IS NULL));

INSERT INTO missions (id, season_id, nombre, objetivo_tipo, objetivo_valor, recompensa, orden) VALUES
  ('M01', 'winter-2026', 'Síguenos el ritmo',        'follow_tiktok',       1,     50, 1),
  ('M02', 'winter-2026', 'Únete al lado rojo',       'sub_youtube',         1,     50, 2),
  ('M03', 'winter-2026', 'Únete a la manada',        'join_discord',        1,     50, 3),
  ('M04', 'winter-2026', 'Calentando motores',       'stream_seconds',  14400,    100, 4),
  ('M05', 'winter-2026', '¿Quién necesita dormir?',  'stream_seconds',  28800,    200, 5),
  ('M06', 'winter-2026', 'Skin Hunter',              'overlays_distintos',   3,    100, 6),
  ('M07', 'winter-2026', 'En todas partes',          'multistream',         1,    100, 7),
  ('M08', 'winter-2026', 'Chat en llamas',           'tts_leidos',         100,    200, 8),
  ('M09', 'winter-2026', 'Dale Play',                'canciones_chat',      15,    100, 9);
