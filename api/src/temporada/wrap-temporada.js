'use strict';

const { wrap, fail } = require('../lib/errores');

// Errores de dominio de la temporada -> respuesta HTTP. Lo no listado sigue al
// handler global (500).
const MAPA = {
  saldo_insuficiente: [402, 'errors.insufficientBalance'],
  producto_no_encontrado: [404, 'errors.productNotFound'],
  producto_ya_poseido: [409, 'errors.alreadyOwned'],
  bola_no_encontrada: [404, 'errors.ballNotFound'],
  paquete_invalido: [400, 'errors.invalidBody'],
};

/** wrap() de handlers async + traduccion de los errores de dominio de la temporada. */
function wrapTemporada(handler) {
  return wrap(async (req, res) => {
    try {
      await handler(req, res);
    } catch (err) {
      const destino = MAPA[err.code];
      if (!destino) throw err;
      fail(res, destino[0], destino[1], err.message);
    }
  });
}

module.exports = { wrapTemporada };
