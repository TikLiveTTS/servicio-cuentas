# Webhooks
- Endpoint: `POST /api/webhooks/polar` (raw body, firma Standard Webhooks; secreto `whsec_` o `polar_whs_`).
- Dedupe: header `webhook-id` → `webhook_events`. (Pendiente: también `event_id` del payload.)
- Eventos de suscripción manejados: created/updated/active/canceled/revoked/uncanceled/past_due. Producto fuera de catálogo → se ignora con log `ALERTA`.
- A agregar (Coins): `order.paid` (`billing_reason: purchase`), `order.refunded`.
- Eventos desconocidos: se responde 200 sin acción.
