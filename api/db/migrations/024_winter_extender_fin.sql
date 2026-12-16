-- 024_winter_extender_fin.sql — la Winter Season se extiende del 30-dic-2026 al 15-ene-2027 (UTC, borde incluido).
-- No se edita la 015 (ya aplicada): la fecha de fin vive en la fila de `seasons`.

UPDATE seasons SET ends_at = '2027-01-15T23:59:59Z' WHERE id = 'winter-2026';
