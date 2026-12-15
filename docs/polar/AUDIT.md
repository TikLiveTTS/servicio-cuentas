# Auditoría Polar (2026-12-15)
Todo Polar vive en `api/src/polar/*`, `routes/webhook-polar.js`, `jobs/reconciliar.js`, `scripts/polar-precios.js`, `config.js`. Sin SDK (fetch nativo vía `polarFetch`), sin Edge Functions. `tiktok-tts` y `telemetria-tts` no llaman a Polar.

| Hallazgo | Riesgo | Estado |
|---|---|---|
| No se enviaba `Polar-Version` (flotaba en "Current"; 2027-01 pasa a Current el 2027-01-01) | ALTO | Corregido: header fijo desde `POLAR_API_VERSION` |
| `resolverPlanId` devolvía `'pro'` ante producto desconocido | ALTO (integridad) | Corregido: `null` + alerta, no se concede |
| `polarFetch` reintentaba POST (riesgo de duplicar checkouts) | MEDIO | Corregido: POST sin reintento salvo `idempotent: true` |
| Webhook no fija `api_version` por endpoint | MEDIO | Pendiente (se hace en Polar, requiere autorización) |
| `scripts/polar-precios.js` sin versión | MEDIO | Corregido: header + `POLAR_BASE_URL` |
| Dedupe solo por `webhook-id` | BAJO | Pendiente: `polar_event_id` (mig. 022) |
