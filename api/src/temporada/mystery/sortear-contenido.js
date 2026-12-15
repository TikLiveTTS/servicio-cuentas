'use strict';

const { elegirPorPeso, sumaPesos } = require('../ruleta/sortear-ponderado');

/**
 * Segundo sorteo: que hay dentro de la Mystery Ball. Variantes de la
 * categoria equiprobables. `azar(max)` devuelve un entero en [1, max].
 * @returns {{categoria: string, variante: number|null}}
 */
function sortearContenido(mystery, azar) {
  const premio = elegirPorPeso(mystery.rewards, azar(sumaPesos(mystery.rewards)));
  return { categoria: premio.id, variante: premio.variants ? azar(premio.variants) : null };
}

module.exports = { sortearContenido };
