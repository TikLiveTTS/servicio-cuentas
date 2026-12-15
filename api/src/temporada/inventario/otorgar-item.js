'use strict';

const { acreditarCoinsTx } = require('../wallet/acreditar-coins-tx');

/**
 * Entrega un item al inventario. Si ya lo tenia (PK del inventario) no se
 * duplica: se compensa con `coinsDuplicado` Coins (0 = sin compensacion).
 * @returns {Promise<{itemId: string, duplicado: boolean, compensacion: number}>}
 */
async function otorgarItem(client, { userId, seasonId, itemId, tipo, origen, coinsDuplicado, refCompensacion }) {
  const { rowCount } = await client.query(
    `INSERT INTO season_inventory (user_id, season_id, item_id, tipo, origen)
     VALUES ($1, $2, $3, $4, $5) ON CONFLICT DO NOTHING`,
    [userId, seasonId, itemId, tipo, origen]
  );
  if (rowCount === 1) return { itemId, duplicado: false, compensacion: 0 };

  if (coinsDuplicado > 0) {
    await acreditarCoinsTx(client, {
      userId, seasonId, cantidad: coinsDuplicado, origin: 'duplicate_item', idempotencyKey: `duplicate_item:${refCompensacion}`,
    });
  }
  return { itemId, duplicado: true, compensacion: coinsDuplicado };
}

module.exports = { otorgarItem };
