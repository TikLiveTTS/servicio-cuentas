# Reporte de pruebas
2026-12-15, Docker local (postgres:15), `npm test` en `api/`: **135/135 OK** (133 previos + 2 de contrato).
Nuevos: `test/polar-contrato.test.js` (solo `polar/cliente.js` habla con polar.sh; header `Polar-Version`; POST sin reintento, GET con reintento). Actualizados: `planes-mensuales` y `webhook-flujo` (producto desconocido ya no concede Pro).
Pendiente: sandbox real con `Polar-Version: 2027-01` (requiere credenciales sandbox).

## Sandbox real (2026-12-15), org "TikLiveTTS Sandbox", cliente `polarFetch` con `POLAR_BASE_URL` sandbox
| Operación | 2026-10 | 2027-01 |
|---|---|---|
| GET /products | 200 | 200 |
| GET /subscriptions | 200 | 200 (sin `price`, `price_id`, `user`, `user_id`; no los usamos) |
| POST /checkouts (`products`, `external_customer_id`, metadata) | 201 | 201 |
Versiones aceptadas por la API: 2026-04, 2026-10, 2027-01 (2026-07 y 2027-04 → 404). Sin cabecera, producción sirve 2026-10.
Pendiente en sandbox: webhooks (firma/duplicados/fuera de orden), cambio de producto (proration), cancelar/revocar, refund.

## Mapeo de suscripciones reales, 2026-10 vs 2027-01 (sandbox, solo lectura, 2026-12-15)
11 suscripciones leídas con ambas versiones y pasadas por `camposSuscripcion`: **11/11 idénticas**, todas resuelven a un plan (ninguna cae en "producto desconocido"). Los campos removidos en 2027-01 (`price`, `price_id`, `user`, `user_id`) no los usamos.
No se hicieron cambios de producto, cancelaciones ni reembolsos: el sandbox tiene suscripciones de testers reales y el endpoint de webhook del sandbox (`d5495bf3…`, `api_version: 2026-04`) apunta a la URL de PRODUCCIÓN (`cuentas.tiklivetts.es/api/webhooks/polar`), así que cualquier mutación dispararía una entrega hacia producción.
Pendiente: proration (`next_period`), refund y webhooks con `api_version=2027-01` — requieren un receptor de pruebas propio (o un deploy de staging) y suscripciones/órdenes creadas a propósito.

## Producción, solo lectura (2026-12-15)
23 suscripciones reales leídas con 2026-10 y 2027-01 y comparados los campos que usamos (`product_id`, `status`, `cancel_at_period_end`, `current_period_end`, `ends_at`, `recurring_interval`, `pending_update.product_id`, `customer.external_id`, `metadata.user_id`): **23/23 idénticas**, todas con usuario resoluble. La API de producción acepta ambas versiones. El webhook de producción (`b9efdf10…`) está explícitamente en `api_version: 2026-04`.
