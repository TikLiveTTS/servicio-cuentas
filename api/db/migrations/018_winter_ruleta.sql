-- 018_winter_ruleta.sql — Fase 4 de Winter Season: configuracion versionada y
-- tiradas de la ruleta (Lucky Drop).
--
-- season_config guarda la economia (costo, pesos, premios, duplicados) como
-- JSON versionado: se ajusta sin publicar la app y cada tirada registra la
-- version que uso. Solo UNA version activa por season (indice parcial). Los
-- pesos se validan en codigo (ruleta/validar-config.js) al leerla.
--
-- No toca ninguna tabla existente. Reversible (rollback/018_*.down.sql).

CREATE TABLE season_config (
  season_id  text NOT NULL REFERENCES seasons(id),
  version    integer NOT NULL,
  config     jsonb NOT NULL,
  activa     boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (season_id, version)
);
CREATE UNIQUE INDEX season_config_una_activa ON season_config (season_id) WHERE activa;

CREATE TABLE season_spins (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  season_id       text NOT NULL REFERENCES seasons(id),
  config_version  integer NOT NULL,
  costo           integer NOT NULL CHECK (costo >= 0),
  gratis          boolean NOT NULL,
  roll            integer NOT NULL,          -- 1..suma de pesos (auditoria)
  premio_id       text NOT NULL,
  resultado       jsonb NOT NULL,            -- lo que se le devolvio al cliente (para reintentos idempotentes)
  idempotency_key text NOT NULL UNIQUE,
  created_at      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX season_spins_user_idx ON season_spins (user_id, season_id, created_at DESC);

INSERT INTO season_config (season_id, version, activa, config) VALUES
  ('winter-2026', 1, true, '{
    "spin_cost": 200,
    "free_spins_per_user": 1,
    "rewards": [
      { "id": "coin_drop",    "amount": 50,  "weight": 1931 },
      { "id": "coin_boost",   "amount": 100, "weight": 1545 },
      { "id": "coin_jackpot", "amount": 200, "weight": 773 },
      { "id": "mystery_ball",               "weight": 5500 },
      { "id": "pro_monthly",  "months": 1,   "weight": 250 },
      { "id": "pro_yearly",   "months": 12,  "weight": 1 }
    ],
    "mystery_ball": {
      "rewards": [
        { "id": "meme",      "variants": 5,  "weight": 42 },
        { "id": "wallpaper", "variants": 5,  "weight": 45 },
        { "id": "overlay",   "variants": 4,  "weight": 8 },
        { "id": "no_ads",    "months": 1,    "weight": 5 }
      ],
      "items": {
        "meme": ["meme_01","meme_02","meme_03","meme_04","meme_05"],
        "wallpaper": ["wallpaper_1","wallpaper_2","wallpaper_3","wallpaper_4","wallpaper_5"],
        "overlay": ["winter_chat","winter_music","winter_goals","winter_alerts"]
      }
    },
    "duplicate_coins": { "meme": 0, "wallpaper": 50, "overlay": 200, "pro_monthly": 200, "pro_yearly": 200, "no_ads": 200 }
  }'::jsonb);
