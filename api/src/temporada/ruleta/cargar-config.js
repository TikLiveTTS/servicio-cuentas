'use strict';

const { validarConfig } = require('./validar-config');
const { ConfigInvalidaError } = require('./errores');

/**
 * Config de la season: la activa, o una `version` concreta (para abrir una bola
 * con las reglas con que se otorgo). `ejecutor` = pool o client de transaccion.
 * @returns {Promise<{version: number, config: object}>}
 */
async function cargarConfig(ejecutor, seasonId, version = null) {
  const { rows } = await ejecutor.query(
    version == null
      ? `SELECT version, config FROM season_config WHERE season_id = $1 AND activa`
      : `SELECT version, config FROM season_config WHERE season_id = $1 AND version = $2`,
    version == null ? [seasonId] : [seasonId, version]
  );
  if (!rows[0]) throw new ConfigInvalidaError(`sin configuracion ${version == null ? 'activa' : `v${version}`} para ${seasonId}`);
  return { version: rows[0].version, config: validarConfig(rows[0].config) };
}

module.exports = { cargarConfig };
