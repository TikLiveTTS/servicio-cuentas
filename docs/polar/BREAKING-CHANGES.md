# Breaking changes 2027-01 que tocan nuestro código
Fuente: changelog oficial de Polar (leído 2026-12-15). Verificar contra el payload real en sandbox antes de subir la versión: "Next" puede cambiar hasta congelarse.
- Removidos de suscripciones: `user`, `price`/`price_id`; `started_at` pasa a no nulo. Nosotros leemos `product_id`, `customer.external_id`, `pending_update.product_id`, `current_period_end`, `ends_at`: no dependen de lo removido.
- PATCH de producto: no se puede enviar `null` en campos no anulables ni `recurring_interval(_count)` (afecta `scripts/polar-precios.js`: solo envía `prices`).
- Proration (`cambiar-producto.js` usa `next_period`): cambia la semántica por defecto → validar en sandbox.
- Webhooks: `secret` custom deja de aceptarse (2026-10); los endpoints nuevos firman con Standard Webhooks.
