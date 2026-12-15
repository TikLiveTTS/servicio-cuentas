'use strict';

class ConfigInvalidaError extends Error {
  constructor(motivo) {
    super(`Configuracion de temporada invalida: ${motivo}`);
    this.code = 'config_invalida';
  }
}

module.exports = { ConfigInvalidaError };
