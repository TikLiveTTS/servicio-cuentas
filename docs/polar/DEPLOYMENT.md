# Despliegue
1. Backup de Postgres. 2. Migraciones aditivas. 3. Deploy del handler con `POLAR_API_VERSION` = versión actual. 4. Sandbox con 2027-01. 5. Subir a 2027-01 con autorización. 6. Webhook nuevo en paralelo. 7. Smoke + monitoreo.
Antes del primer deploy: confirmar en el dashboard de Polar la versión que usa hoy la organización y fijarla en `POLAR_API_VERSION` (si el default `2026-10` no coincide).
