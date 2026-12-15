# Despliegue
1. Backup de Postgres. 2. Migraciones aditivas. 3. Deploy del handler con `POLAR_API_VERSION` = versión actual. 4. Sandbox con 2027-01. 5. Subir a 2027-01 con autorización. 6. Webhook nuevo en paralelo. 7. Smoke + monitoreo.
Decisión 2026-12-15: el default es `2027-01` (probada en sandbox: products, subscriptions, checkout). Producción hoy flota en `2026-10` hasta el primer deploy de este código. Pendiente tras el deploy: webhook nuevo con `api_version=2027-01` (hace falta una API key de producción válida) y probar en sandbox webhooks/proration/refund.
