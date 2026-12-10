-- 017_winter_distinct_progress.sql — soporte para misiones que cuentan VALORES
-- DISTINTOS (M06: "3 overlays diferentes") en vez de una suma de eventos
-- (registrar-progreso.js / 016_winter_missions.sql ya cubre las que suman).
--
-- distinct_progress es el set de valores vistos; mission_progress.progreso
-- para este tipo de mision siempre es COUNT(*) de esa tabla, nunca una resta
-- (una vez visto un overlay cuenta para siempre en la season).

CREATE TABLE distinct_progress (
  user_id       uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  season_id     text NOT NULL REFERENCES seasons(id),
  objetivo_tipo text NOT NULL,
  valor         text NOT NULL,
  created_at    timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, season_id, objetivo_tipo, valor)
);
