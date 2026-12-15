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
