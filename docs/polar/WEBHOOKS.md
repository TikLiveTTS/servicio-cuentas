# Webhooks
- Endpoint: `POST /api/webhooks/polar` (raw body, firma Standard Webhooks; secreto `whsec_` o `polar_whs_`).
- Dedupe: header `webhook-id` → `webhook_events`. (Pendiente: también `event_id` del payload.)
- Eventos de suscripción manejados: created/updated/active/canceled/revoked/uncanceled/past_due. Producto fuera de catálogo → se ignora con log `ALERTA`.
- A agregar (Coins): `order.paid` (`billing_reason: purchase`), `order.refunded`.
- Eventos desconocidos: se responde 200 sin acción.

## Migración del webhook a api_version 2027-01 (procedimiento)
`POLAR_WEBHOOK_SECRET` admite varios secretos separados por coma (el servidor acepta el que firme bien).
1. Desplegar este código (sin cambiar aún el secreto).
2. Crear en Polar un endpoint nuevo (mismo URL y eventos, `api_version=2027-01`); Polar genera el secret (`whsec_…`). Guardarlo en Coolify como `POLAR_WEBHOOK_SECRET="<viejo>,<nuevo>"` y redeploy/restart. No pegar secretos en chats ni commits.
3. Verificar que llegan entregas 2xx desde el endpoint nuevo.
4. Desactivar el endpoint viejo (`b9efdf10…`, 2026-04) y dejar solo el secreto nuevo.
Ventana de solapamiento: ambos endpoints envían el mismo evento con distinto `webhook-id`; los upserts son idempotentes, pero el email de bienvenida de `subscription.created` podría duplicarse. Mantener el solapamiento lo mínimo (pasos 3→4 seguidos).
