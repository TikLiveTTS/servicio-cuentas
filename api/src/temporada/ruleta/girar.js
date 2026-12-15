'use strict';

const { transaction } = require('../../db');
const { bloquearWallet } = require('../wallet/bloquear-wallet');
const { descontarCoinsTx } = require('../wallet/descontar-coins-tx');
const { acreditarCoinsTx } = require('../wallet/acreditar-coins-tx');
const { saldoTx } = require('../wallet/saldo-tx');
const { darBienvenida } = require('../wallet/dar-bienvenida');
const { otorgarBeneficio } = require('../entitlements/otorgar-beneficio');
const { otorgarBola } = require('../mystery/otorgar-bola');
const { cargarConfig } = require('./cargar-config');
const { azarSeguro, elegirPorPeso, sumaPesos } = require('./sortear-ponderado');

const detallePremio = ({ id, amount, months }) => ({ id, ...(amount && { amount }), ...(months && { months }) });

/**
 * Una tirada, todo en UNA transaccion: consumir tirada gratis o descontar el
 * costo, sortear en el servidor, registrar la tirada y entregar el premio. Si
 * algo falla se revierte todo. El bloqueo de la wallet serializa al usuario;
 * la clave se mira DESPUES del bloqueo, asi una repeticion simultanea ve la
 * tirada de la primera y devuelve su resultado sin tirar de nuevo.
 *
 * `azar(max)` devuelve un entero en [1, max]: solo se inyecta en tests.
 *
 * `repetida` = la peticion ya se habia procesado (reintento); `duplicado`/`compensacion`
 * = el premio de beneficio ya lo tenia y se pago en Coins.
 * @returns {Promise<{spinId, premio, gratis, costo, balance, bolaId?, beneficio?, repetida}>}
 * @throws {SaldoInsuficienteError}
 */
async function girar({ userId, seasonId, idempotencyKey, azar = azarSeguro }) {
  const clave = `spin:${userId}:${idempotencyKey}`;

  return transaction(async (client) => {
    await bloquearWallet(client, userId, seasonId);

    const previo = await client.query(`SELECT id, resultado FROM season_spins WHERE idempotency_key = $1`, [clave]);
    if (previo.rows[0]) {
      return { spinId: previo.rows[0].id, ...previo.rows[0].resultado, balance: await saldoTx(client, userId, seasonId), repetida: true };
    }

    await darBienvenida(client, { userId, seasonId }); // quien llega directo a girar tambien parte de sus 200
    const { version, config } = await cargarConfig(client, seasonId);
    const { rows: usadas } = await client.query(
      `SELECT count(*)::int AS n FROM season_spins WHERE user_id = $1 AND season_id = $2 AND gratis`,
      [userId, seasonId]
    );
    const gratis = usadas[0].n < config.free_spins_per_user;
    const costo = gratis ? 0 : config.spin_cost;
    if (!gratis) {
      await descontarCoinsTx(client, { userId, seasonId, cantidad: costo, origin: 'spin_cost', idempotencyKey: `spin_cost:${clave}` });
    }

    const roll = azar(sumaPesos(config.rewards));
    const premio = elegirPorPeso(config.rewards, roll);
    const resultado = { premio: detallePremio(premio), gratis, costo };
    const { rows } = await client.query(
      `INSERT INTO season_spins (user_id, season_id, config_version, costo, gratis, roll, premio_id, resultado, idempotency_key)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING id`,
      [userId, seasonId, version, costo, gratis, roll, premio.id, resultado, clave]
    );
    const spinId = rows[0].id;

    if (premio.amount) {
      await acreditarCoinsTx(client, { userId, seasonId, cantidad: premio.amount, origin: 'spin_prize', originRef: spinId, idempotencyKey: `spin_prize:${clave}` });
    } else if (premio.months) {
      const b = await otorgarBeneficio(client, {
        userId, seasonId, tipo: 'pro', premioId: premio.id, meses: premio.months, origen: 'spin', origenRef: spinId,
        coinsDuplicado: config.duplicate_coins[premio.id], refCompensacion: spinId,
      });
      Object.assign(resultado, b.otorgado ? { beneficio: { tipo: b.tipo, hasta: b.hasta } } : { duplicado: true, compensacion: b.compensacion });
    } else {
      resultado.bolaId = await otorgarBola(client, { userId, seasonId, spinId, configVersion: version, mystery: config.mystery_ball, azar });
    }
    await client.query(`UPDATE season_spins SET resultado = $2 WHERE id = $1`, [spinId, resultado]);

    return { spinId, ...resultado, balance: await saldoTx(client, userId, seasonId), repetida: false };
  });
}

module.exports = { girar };
