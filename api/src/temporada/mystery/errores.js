'use strict';

class BolaNoEncontradaError extends Error {
  constructor(ballId) {
    super(`Mystery Ball ${ballId} no encontrada`);
    this.code = 'bola_no_encontrada';
  }
}

module.exports = { BolaNoEncontradaError };
