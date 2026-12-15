-- Winter Season: en vez de una tirada con costo 0, cada usuario nuevo recibe 200 Coins de bienvenida y su primera tirada
-- las gasta como cualquier otra (ve el saldo en la wallet desde el primer momento).
-- La config v1 ya esta en uso (registrada en las tiradas), asi que se publica una v2 y se activa; la v1 queda como historial.
UPDATE season_config SET activa = false WHERE season_id = 'winter-2026' AND version = 1;

INSERT INTO season_config (season_id, version, activa, config)
SELECT season_id, 2, true, config || '{"free_spins_per_user": 0, "welcome_coins": 200}'::jsonb
  FROM season_config WHERE season_id = 'winter-2026' AND version = 1;
