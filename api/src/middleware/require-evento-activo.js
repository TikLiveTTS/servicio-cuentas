'use strict';

const { fail } = require('../lib/errores');
const { exigirEventoActivo } = require('../temporada/evento/exigir-evento-activo');
const { EventoInactivoError } = require('../temporada/evento/errores');

// Para rutas /temporada/:seasonId/... que mueven progreso o coins.
async function requireEventoActivo(req, res, next) {
  try {
    await exigirEventoActivo(req.params.seasonId);
    next();
  } catch (err) {
    if (err instanceof EventoInactivoError) return fail(res, 409, 'errors.eventInactive', err.message);
    next(err);
  }
}

module.exports = { requireEventoActivo };
