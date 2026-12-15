'use strict';

const db = require('../../db');
const { catalogoCoins, MONEDA } = require('../../polar/catalogo-coins');
const { bloquearWallet } = require('../wallet/bloquear-wallet');
const { acreditarCoinsTx } = require('../wallet/acreditar-coins-tx');
const { descontarCoinsTx } = require('../wallet/descontar-coins-tx');

// Campos de la orden de Polar (webhook order.paid / order.refunded). Se leen con tolerancia entre versiones de la API.
const importeDe = (o) => o.total_amount ?? o.amount ?? o.net_amount;
const productoDe = (o) => o.product_id ?? o.product?.id;
const usuarioDe = (o) => o.customer?.external_id ?? o.customer?.external_customer_id ?? o.metadata?.user_id;

/**
 * order.paid de un paquete de Coins. Acredita SOLO si: es una compra (no renovacion), el producto es un paquete nuestro,
 * importe y moneda son exactamente los del servidor y la temporada existe. Idempotente por orden.
 * @returns {Promise<{estado: 'acreditada'|'duplicada'|'ignorada', motivo?: string}>}
 */
async function procesarOrdenPagada(order) {
  if (order.billing_reason && order.billing_reason !== 'purchase') return { estado: 'ignorada', motivo: 'no_es_compra' };
  const paquete = catalogoCoins().find((p) => p.productId && p.productId === productoDe(order));
  if (!paquete) return { estado: 'ignorada', motivo: 'producto_desconocido' }; // p. ej. una suscripcion: otro flujo
  if (importeDe(order) !== paquete.cents || String(order.currency).toLowerCase() !== MONEDA) return { estado: 'ignorada', motivo: 'importe_no_coincide' };
  const userId = usuarioDe(order);
  const seasonId = order.metadata?.season_id;
  if (!userId || !seasonId) return { estado: 'ignorada', motivo: 'sin_usuario_o_temporada' };

  return db.transaction(async (client) => {
    const existe = await client.query(`SELECT 1 FROM seasons WHERE id = $1`, [seasonId]);
    const usuario = await client.query(`SELECT 1 FROM users WHERE id = $1`, [userId]);
    if (!existe.rowCount || !usuario.rowCount) return { estado: 'ignorada', motivo: 'usuario_o_temporada_inexistente' };
    await bloquearWallet(client, userId, seasonId);
    const nueva = await client.query(
      `INSERT INTO polar_orders (polar_order_id, user_id, season_id, product_id, coins, amount_cents, currency)
       VALUES ($1, $2, $3, $4, $5, $6, $7) ON CONFLICT (polar_order_id) DO NOTHING`,
      [order.id, userId, seasonId, paquete.productId, paquete.coins, paquete.cents, MONEDA]
    );
    if (!nueva.rowCount) return { estado: 'duplicada' };
    await acreditarCoinsTx(client, { userId, seasonId, cantidad: paquete.coins, origin: 'coin_order', idempotencyKey: `coin_order:${order.id}` });
    return { estado: 'acreditada' };
  });
}

/**
 * order.refunded: quita las coins de esa orden. Una sola vez por orden.
 * ponytail: se quita como mucho el saldo actual (la wallet no admite negativos); las coins ya gastadas no se recuperan.
 * Un reembolso tras gastar sale gratis por <= 6 USD de coins; si abusan, permitir saldo negativo con funcion dedicada.
 */
async function procesarOrdenReembolsada(order) {
  return db.transaction(async (client) => {
    const { rows } = await client.query(`SELECT user_id, season_id, coins, status FROM polar_orders WHERE polar_order_id = $1 FOR UPDATE`, [order.id]);
    const orden = rows[0];
    if (!orden) return { estado: 'ignorada', motivo: 'orden_desconocida' };
    if (orden.status === 'refunded') return { estado: 'duplicada' };
    const saldo = await bloquearWallet(client, orden.user_id, orden.season_id);
    const quitar = Math.min(orden.coins, saldo);
    if (quitar > 0) {
      await descontarCoinsTx(client, { userId: orden.user_id, seasonId: orden.season_id, cantidad: quitar, origin: 'coin_refund', idempotencyKey: `coin_refund:${order.id}` });
    }
    await client.query(`UPDATE polar_orders SET status = 'refunded', revoked_coins = $2, refunded_at = now() WHERE polar_order_id = $1`, [order.id, quitar]);
    return { estado: 'revocada', revocadas: quitar };
  });
}

module.exports = { procesarOrdenPagada, procesarOrdenReembolsada };
