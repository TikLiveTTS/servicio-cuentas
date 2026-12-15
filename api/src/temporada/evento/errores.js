'use strict';

class EventoInactivoError extends Error {
  constructor(seasonId, motivo) {
    super(`El evento ${seasonId} no esta activo (${motivo})`);
    this.code = 'evento_inactivo';
    this.motivo = motivo; // 'no_existe' | 'desactivado' | 'no_empezo' | 'terminado'
  }
}

module.exports = { EventoInactivoError };
