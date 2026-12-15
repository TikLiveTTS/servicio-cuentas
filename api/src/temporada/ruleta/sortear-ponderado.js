'use strict';

const crypto = require('node:crypto');

/** Entero uniforme en [1, max] con el CSPRNG del sistema (nunca Math.random). */
function azarSeguro(max) {
  return crypto.randomInt(1, max + 1);
}

const sumaPesos = (lista) => lista.reduce((acc, r) => acc + r.weight, 0);

/** Premio cuyo rango acumulado contiene `roll` (1..suma de pesos, bordes incluidos). */
function elegirPorPeso(lista, roll) {
  let acumulado = 0;
  for (const r of lista) {
    acumulado += r.weight;
    if (roll <= acumulado) return r;
  }
  throw new Error(`roll ${roll} fuera de rango (suma ${acumulado})`);
}

module.exports = { azarSeguro, elegirPorPeso, sumaPesos };
