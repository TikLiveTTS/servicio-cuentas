'use strict';

const { transaction } = require('../../db');
const { bloquearWallet } = require('../wallet/bloquear-wallet');
const { descontarCoinsTx } = require('../wallet/descontar-coins-tx');
const { saldoTx } = require('../wallet/saldo-tx');
const { ProductoNoEncontradoError, ProductoYaPoseidoError } = require('./errores');

/**
 * Compra un overlay con Coins: comprobar saldo, descontar y entregar en UNA
 * transaccion. Precio del servidor. Un item que ya posees (comprado o ganado
 * en una bola) no se vuelve a vender.
 * @returns {Promise<{productId, precio, balance, duplicado}>}
 * @throws {ProductoNoEncontradoError|ProductoYaPoseidoError|SaldoInsuficienteError}
 */
async function comprarProducto({ userId, seasonId, productId, idempotencyKey }) {
  const clave = `shop:${userId}:${idempotencyKey}`;

  return transaction(async (client) => {
    await bloquearWallet(client, userId, seasonId);

    const previa = await client.query(`SELECT product_id, precio_coins FROM season_purchases WHERE idempotency_key = $1`, [clave]);
    if (previa.rows[0]) {
      return { productId: previa.rows[0].product_id, precio: previa.rows[0].precio_coins, balance: await saldoTx(client, userId, seasonId), duplicado: true };
    }

    const { rows } = await client.query(
      `SELECT id, tipo, precio_coins FROM season_products WHERE season_id = $1 AND id = $2 AND activo`,
      [seasonId, productId]
    );
    const producto = rows[0];
    if (!producto) throw new ProductoNoEncontradoError(productId);

    const poseido = await client.query(
      `SELECT 1 FROM season_inventory WHERE user_id = $1 AND season_id = $2 AND item_id = $3`,
      [userId, seasonId, productId]
    );
    if (poseido.rowCount) throw new ProductoYaPoseidoError(productId);

    const cobro = await descontarCoinsTx(client, {
      userId, seasonId, cantidad: producto.precio_coins, origin: 'shop_purchase', idempotencyKey: `shop_purchase:${clave}`,
    });
    await client.query(
      `INSERT INTO season_inventory (user_id, season_id, item_id, tipo, origen) VALUES ($1, $2, $3, $4, 'shop')`,
      [userId, seasonId, productId, producto.tipo]
    );
    await client.query(
      `INSERT INTO season_purchases (user_id, season_id, product_id, precio_coins, movement_id, idempotency_key)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [userId, seasonId, productId, producto.precio_coins, cobro.movementId, clave]
    );
    return { productId, precio: producto.precio_coins, balance: cobro.balance, duplicado: false };
  });
}

module.exports = { comprarProducto };
