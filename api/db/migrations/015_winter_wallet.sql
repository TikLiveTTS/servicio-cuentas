-- 015_winter_wallet.sql — Fase 2 de Winter Season: economia central (TikCoins).
--
-- Solo 3 tablas (seasons, wallets, wallet_movements): el resto del modelo
-- (ruleta, misiones, tienda, pagos, grants temporales) se agrega en
-- migraciones propias de sus fases, cada una aditiva, para no acoplar el
-- rollback de una fase con el de otra.
--
-- No toca ninguna tabla existente. Reversible de una (ver rollback/015_*.down.sql).

CREATE TABLE seasons (
  id         text PRIMARY KEY,            -- 'winter-2026'
  nombre     text NOT NULL,
  moneda     text NOT NULL DEFAULT 'tikcoins',
  starts_at  timestamptz NOT NULL,
  ends_at    timestamptz NOT NULL,
  activa     boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE wallets (
  user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  season_id  text NOT NULL REFERENCES seasons(id),
  -- integer (no bigint): el driver `pg` devuelve bigint como STRING (evita
  -- perder precision arriba de Number.MAX_SAFE_INTEGER), lo que rompe
  -- cualquier aritmetica JS sobre el valor devuelto por la API. Un saldo de
  -- coins de una sola temporada nunca va a acercarse al limite de integer
  -- (~2.147 millones de millones).
  balance    integer NOT NULL DEFAULT 0 CHECK (balance >= 0),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, season_id)
);

-- Ledger inmutable: nunca se hace UPDATE/DELETE sobre una fila ya insertada,
-- solo INSERT. balance_after es el snapshot post-movimiento (auditoria sin
-- recalcular sumando todo el historial). idempotency_key es lo que garantiza
-- que un retry de red (o un doble clic) nunca duplique un credito/descuento.
CREATE TABLE wallet_movements (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id          uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  season_id        text NOT NULL REFERENCES seasons(id),
  delta            integer NOT NULL,
  balance_after    integer NOT NULL,
  origin           text NOT NULL,         -- 'mission_claim'|'spin_cost'|'spin_prize'|'shop_purchase'|'coin_order'|...
  origin_ref       uuid,
  idempotency_key  text NOT NULL UNIQUE,
  created_at       timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX wallet_movements_user_season_idx ON wallet_movements (user_id, season_id, created_at DESC);

-- Fechas en UTC puro (00:00 del 01/12 a 23:59:59 del 30/12 UTC). OJO: el
-- frontend (interfaz/src/componentes/eventos/catalogo.js#enVentana) decide la
-- ventana con la hora LOCAL de la maquina de cada streamer, sin huso fijo --
-- no coincide exacto con esto en los bordes (alguien en UTC+9 puede ver la
-- pestaña un dia antes/despues de que el backend acepte tiradas/misiones).
-- Pendiente de decision: a que huso atarse, o aceptar el desfase de borde.
INSERT INTO seasons (id, nombre, moneda, starts_at, ends_at, activa) VALUES
  ('winter-2026', 'Winter Season', 'tikcoins', '2026-12-01T00:00:00Z', '2026-12-30T23:59:59Z', true);
