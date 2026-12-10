'use strict';

const { query } = require('../../db');

// Lookup fuera de transaccion: lo usan acreditar/descontar-coins para el caso
// de carrera donde DOS requests con la MISMA idempotency_key corren a la vez
// (no una tras otra) -- ambas pasan el chequeo inicial dentro de su propia
// transaccion, pero el UNIQUE de wallet_movements.idempotency_key solo deja
// commitear a una; la otra revienta con 23505 (unique_violation) al intentar
// el INSERT y tiene que ir a buscar el resultado que SI quedo confirmado.
async function buscarMovimientoPorClave(idempotencyKey) {
  const { rows } = await query(
    `SELECT id, balance_after FROM wallet_movements WHERE idempotency_key = $1`,
    [idempotencyKey]
  );
  if (!rows[0]) return null; // no deberia pasar (el 23505 implica que SI hay una fila) salvo timing extremo
  return { movementId: rows[0].id, balance: rows[0].balance_after, duplicado: true };
}

module.exports = { buscarMovimientoPorClave };
