'use strict';

const { query } = require('../../db');
const { EventoInactivoError } = require('./errores');

// Compara contra el reloj de la DB (now()), no el del proceso: un solo reloj
// para todo el ledger. Ventana en UTC, bordes incluidos.
async function exigirEventoActivo(seasonId) {
  const { rows } = await query(
    `SELECT activa, now() < starts_at AS no_empezo, now() > ends_at AS terminado
       FROM seasons WHERE id = $1`,
    [seasonId]
  );
  const s = rows[0];
  if (!s) throw new EventoInactivoError(seasonId, 'no_existe');
  if (!s.activa) throw new EventoInactivoError(seasonId, 'desactivado');
  if (s.no_empezo) throw new EventoInactivoError(seasonId, 'no_empezo');
  if (s.terminado) throw new EventoInactivoError(seasonId, 'terminado');
}

module.exports = { exigirEventoActivo };
