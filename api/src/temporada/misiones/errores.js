'use strict';

class MisionNoCompletadaError extends Error {
  constructor(missionId) {
    super(`La mision ${missionId} todavia no esta completada`);
    this.code = 'mision_no_completada';
    this.missionId = missionId;
  }
}

module.exports = { MisionNoCompletadaError };
