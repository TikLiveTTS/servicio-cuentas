-- 020_winter_tienda.sql — Shop de overlays exclusivos (se pagan con Coins).
-- Los precios viven aqui (servidor), nunca vienen del cliente. UNIQUE
-- (user, season, producto) impide comprar dos veces el mismo overlay.
--
-- No toca ninguna tabla existente. Reversible (rollback/020_*.down.sql).

CREATE TABLE season_products (
  season_id    text NOT NULL REFERENCES seasons(id),
  id           text NOT NULL,                -- = item_id del inventario
  tipo         text NOT NULL,                -- overlay
  precio_coins integer NOT NULL CHECK (precio_coins > 0),
  activo       boolean NOT NULL DEFAULT true,
  PRIMARY KEY (season_id, id)
);

CREATE TABLE season_purchases (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  season_id       text NOT NULL REFERENCES seasons(id),
  product_id      text NOT NULL,
  precio_coins    integer NOT NULL,
  movement_id     uuid NOT NULL REFERENCES wallet_movements(id),
  idempotency_key text NOT NULL UNIQUE,
  created_at      timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, season_id, product_id)
);

INSERT INTO season_products (season_id, id, tipo, precio_coins) VALUES
  ('winter-2026', 'winter_chat',   'overlay', 1800),
  ('winter-2026', 'winter_music',  'overlay', 1200),
  ('winter-2026', 'winter_goals',  'overlay', 1000),
  ('winter-2026', 'winter_alerts', 'overlay', 1400);
