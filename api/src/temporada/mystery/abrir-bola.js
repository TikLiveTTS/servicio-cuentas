'use strict';

const { transaction } = require('../../db');
const { bloquearWallet } = require('../wallet/bloquear-wallet');
const { saldoTx } = require('../wallet/saldo-tx');
const { cargarConfig } = require('../ruleta/cargar-config');
const { otorgarItem } = require('../inventario/otorgar-item');
const { otorgarBeneficio } = require('../entitlements/otorgar-beneficio');
const { BolaNoEncontradaError } = require('./errores');

/**
 * Revela una Mystery Ball: entrega lo que se fijo al otorgarla, con las reglas
 * (version de config) vigentes entonces. Abrirla dos veces devuelve el mismo
 * resultado sin volver a entregar nada. Funciona tambien despues del evento.
 * @returns {Promise<{ballId, categoria, itemId?, beneficio?, duplicado, compensacion, balance, yaAbierta}>}
 */
async function abrirBola({ userId, seasonId, ballId }) {
  return transaction(async (client) => {
    await bloquearWallet(client, userId, seasonId); // serializa; la compensacion por duplicado acredita coins

    const { rows } = await client.query(
      `SELECT * FROM season_mystery_balls WHERE id = $1 AND user_id = $2 AND season_id = $3 FOR UPDATE`,
      [ballId, userId, seasonId]
    );
    const bola = rows[0];
    if (!bola) throw new BolaNoEncontradaError(ballId);
    if (bola.abierta_at) {
      return { ...bola.resultado, balance: await saldoTx(client, userId, seasonId), yaAbierta: true };
    }

    const { config } = await cargarConfig(client, seasonId, bola.config_version);
    const resultado = { ballId, categoria: bola.categoria, duplicado: false, compensacion: 0 };

    if (bola.categoria === 'no_ads') {
      const meses = config.mystery_ball.rewards.find((r) => r.id === 'no_ads').months;
      const b = await otorgarBeneficio(client, {
        userId, seasonId, tipo: 'sin_ads', premioId: 'no_ads', meses, origen: 'mystery_ball', origenRef: ballId,
        coinsDuplicado: config.duplicate_coins.no_ads, refCompensacion: ballId,
      });
      Object.assign(resultado, b.otorgado ? { beneficio: { tipo: b.tipo, hasta: b.hasta } } : { duplicado: true, compensacion: b.compensacion });
    } else {
      const itemId = config.mystery_ball.items[bola.categoria][bola.variante - 1];
      Object.assign(resultado, await otorgarItem(client, {
        userId, seasonId, itemId, tipo: bola.categoria, origen: 'mystery_ball',
        coinsDuplicado: config.duplicate_coins[bola.categoria], refCompensacion: ballId,
      }));
    }

    await client.query(`UPDATE season_mystery_balls SET abierta_at = now(), resultado = $2 WHERE id = $1`, [ballId, resultado]);
    return { ...resultado, balance: await saldoTx(client, userId, seasonId), yaAbierta: false };
  });
}

module.exports = { abrirBola };
