-- Ordenes de Polar de paquetes de Coins (pago unico). `polar_order_id` UNIQUE = una orden acredita una sola vez.
CREATE TABLE polar_orders (
  polar_order_id     text PRIMARY KEY,
  user_id            uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  season_id          text NOT NULL REFERENCES seasons(id),
  product_id         text NOT NULL,
  coins              integer NOT NULL CHECK (coins > 0),
  amount_cents       integer NOT NULL,
  currency           text NOT NULL,
  status             text NOT NULL DEFAULT 'paid' CHECK (status IN ('paid', 'refunded')),
  revoked_coins      integer NOT NULL DEFAULT 0,
  created_at         timestamptz NOT NULL DEFAULT now(),
  refunded_at        timestamptz
);
CREATE INDEX polar_orders_user_idx ON polar_orders (user_id, season_id);
