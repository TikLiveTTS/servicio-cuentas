# Migración a Polar API 2027-01
1. (HECHO en rama) Fijar versión: `POLAR_API_VERSION` (default `2026-10`, **confirmar** que es la versión que hoy usa la cuenta antes de desplegar), `POLAR_BASE_URL`.
2. Probar `2027-01` en sandbox: checkout, orders, subs, refund, webhooks duplicados/fuera de orden/firma inválida/Polar caído.
3. Si sandbox y prod aceptan 2027-01: `POLAR_API_VERSION=2027-01` en Coolify (requiere autorización explícita).
4. Crear un endpoint de webhook nuevo con `api_version=2027-01` en paralelo (dedupe por `event_id`), verificar, y recién entonces desactivar el viejo. Migrar el cliente NO migra los webhooks.
5. Smoke + monitoreo + reconciliación (cada 6 h).
Si 2027-01 no está habilitada en prod: dejar fijada la versión actual y la activación lista.
