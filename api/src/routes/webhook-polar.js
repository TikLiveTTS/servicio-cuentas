'use strict';

const express = require('express');
const { verificarFirma } = require('../polar/verificar-firma');
const { marcarEventoWebhook } = require('../queries/marcar-evento-webhook');
const { upsertSuscripcion } = require('../queries/upsert-suscripcion');
const { buscarUsuarioPorEmail } = require('../queries/buscar-usuario-por-email');
const { buscarUsuarioPorId } = require('../queries/buscar-usuario-por-id');
const { camposSuscripcion } = require('../polar/campos-suscripcion');
const { enviarEmail } = require('../email/enviar-email');
const { plantillaBienvenida } = require('../email/plantilla-bienvenida');
const { procesarOrdenPagada, procesarOrdenReembolsada } = require('../temporada/pagos/procesar-orden');

const router = express.Router();

// Eventos de suscripcion que nos interesan. 'subscription.updated' es catch-all
// (trae el estado completo); los otros son bordes explicitos.
const RELEVANTES = new Set([
  'subscription.created',
  'subscription.updated',
  'subscription.active',
  'subscription.canceled',
  'subscription.revoked',
  'subscription.uncanceled',
  'subscription.past_due',
]);

// Resuelve nuestro users.id desde el payload de suscripcion de Polar.
async function resolverUserId(sub) {
  const ext = sub.customer && (sub.customer.external_id || sub.customer.external_customer_id);
  if (ext) return ext;
  if (sub.metadata && sub.metadata.user_id) return sub.metadata.user_id;
  const email = sub.customer && sub.customer.email;
  if (email) {
    const u = await buscarUsuarioPorEmail(email);
    if (u) return u.id;
  }
  return null;
}

// express.raw: firma standardwebhooks necesita el cuerpo sin parsear.
router.post('/webhooks/polar', express.raw({ type: '*/*' }), async (req, res) => {
  let evento;
  try {
    evento = verificarFirma(req.body, req.headers);
  } catch (err) {
    if (err.code === 'polar_no_configurado') {
      return res.status(501).json({ error: 'Webhook no configurado', errorKey: 'errors.notImplemented' });
    }
    return res.status(403).json({ error: 'Firma invalida', errorKey: 'errors.invalidSignature' });
  }

  try {
    // Pago unico de un paquete de Coins (Winter Season). Una suscripcion tambien genera order.*: se ignora por producto.
    // Va ANTES de marcar el evento: procesar es idempotente por orden, asi un fallo no deja el reintento de Polar como "duplicado".
    if (evento.type === 'order.paid' || evento.type === 'order.refunded') {
      const proceso = evento.type === 'order.paid' ? procesarOrdenPagada : procesarOrdenReembolsada;
      const r = await proceso(evento.data);
      console.log(`[webhook-polar] ${evento.type} orden=${evento.data.id} -> ${r.estado}${r.motivo ? ` (${r.motivo})` : ''}`);
      return res.json({ received: true });
    }

    // El id de dedup vive en el header webhook-id (spec Standard Webhooks),
    // no en el body -> evento.id/evento.event_id daban undefined.
    const nuevo = await marcarEventoWebhook(req.headers['webhook-id'], evento.type);
    if (!nuevo) return res.json({ received: true, duplicate: true });

    if (RELEVANTES.has(evento.type)) {
      const sub = evento.data;
      const userId = await resolverUserId(sub);
      if (!userId) {
        console.error(`[webhook-polar] ${evento.type}: sin userId resoluble (sub ${sub.id})`);
      } else {
        const campos = camposSuscripcion(sub);
        if (!campos.planId) {
          // Producto fuera del catalogo: no se concede nada (ver resolver-plan-id.js).
          console.error(`[webhook-polar] ALERTA ${evento.type}: product_id desconocido (${sub.product_id}) sub=${sub.id}, sin cambios`);
          return res.json({ received: true, ignored: 'unknown_product' });
        }
        await upsertSuscripcion({ userId, ...campos });
        console.log(`[webhook-polar] ${evento.type} user=${userId} status=${sub.status}`);

        // Email de agradecimiento, solo en la creacion real de la
        // suscripcion (no en cada actualizacion/renovacion). No se espera
        // ni bloquea la respuesta al webhook: un fallo de envio no debe
        // hacer que Polar reintente el evento entero.
        if (evento.type === 'subscription.created') {
          buscarUsuarioPorId(userId).then((user) => {
            if (!user) return;
            return enviarEmail({
              to: user.email,
              subject: '¡Gracias por suscribirte! · TikLive TTS',
              html: plantillaBienvenida(user.nombre),
            });
          }).catch((err) => console.error('[webhook-polar] fallo el email de bienvenida:', err.message));
        }
      }
    }
    res.json({ received: true });
  } catch (err) {
    // 500 -> Polar reintenta.
    console.error('[webhook-polar] error procesando:', err.stack || err.message);
    res.status(500).json({ error: 'Error interno', errorKey: 'errors.internal' });
  }
});

module.exports = router;
