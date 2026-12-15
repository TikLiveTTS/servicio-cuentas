-- 019_winter_inventario.sql — Mystery Balls, inventario y beneficios temporales
-- (Pro / Sin Ads) ganados en la temporada.
--
-- season_mystery_balls: el CONTENIDO se sortea y se fija al otorgar la bola
-- (categoria + variante) y se revela al abrirla; `resultado` guarda lo que se
-- entrego para que reabrir sea idempotente.
-- season_inventory: PK (user, season, item) = un item no se posee dos veces.
-- season_entitlements: periodos [desde, hasta) de Pro/Sin Ads. Cada premio
-- (pro_monthly, pro_yearly, no_ads) se concede UNA sola vez por usuario
-- (UNIQUE premio_id): si vuelve a salir se compensa con Coins. Un periodo
-- empieza cuando terminan el anterior del mismo tipo y la suscripcion pagada.
--
-- No toca ninguna tabla existente. Reversible (rollback/019_*.down.sql).

CREATE TABLE season_mystery_balls (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id        uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  season_id      text NOT NULL REFERENCES seasons(id),
  spin_id        uuid REFERENCES season_spins(id),
  config_version integer NOT NULL,
  categoria      text NOT NULL,              -- meme | wallpaper | overlay | no_ads
  variante       integer,                    -- 1..N de la categoria (NULL en no_ads)
  abierta_at     timestamptz,
  resultado      jsonb,
  created_at     timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX season_mystery_balls_user_idx ON season_mystery_balls (user_id, season_id, created_at DESC);

CREATE TABLE season_inventory (
  user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  season_id  text NOT NULL REFERENCES seasons(id),
  item_id    text NOT NULL,
  tipo       text NOT NULL,                  -- overlay | wallpaper | meme
  origen     text NOT NULL,                  -- mystery_ball | shop
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, season_id, item_id)
);

CREATE TABLE season_entitlements (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  season_id  text NOT NULL REFERENCES seasons(id),
  tipo       text NOT NULL CHECK (tipo IN ('pro', 'sin_ads')),
  premio_id  text NOT NULL,                  -- pro_monthly | pro_yearly | no_ads
  desde      timestamptz NOT NULL,
  hasta      timestamptz NOT NULL CHECK (hasta > desde),
  origen     text NOT NULL,                  -- spin | mystery_ball
  origen_ref uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, season_id, premio_id)
);
CREATE INDEX season_entitlements_user_idx ON season_entitlements (user_id, tipo, hasta DESC);
