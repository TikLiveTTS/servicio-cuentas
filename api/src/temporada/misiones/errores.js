'use strict';

class MisionNoCompletadaError extends Error {
  constructor(missionId) {
    super(`La mision ${missionId} todavia no esta completada`);
    this.code = 'mision_no_completada';
    this.missionId = missionId;
  }
}

module.exports = { MisionNoCompletadaError };

class ProgresoInvalidoError extends Error {
  constructor(motivo, detalle) {
    super(`Progreso rechazado: ${motivo}${detalle ? ` (${detalle})` : ''}`);
    this.code = 'progreso_invalido';
    this.motivo = motivo; // 'tipo_desconocido' | 'delta_excede_tope' | 'mas_rapido_que_tiempo_real'
  }
}

module.exports.ProgresoInvalidoError = ProgresoInvalidoError;
