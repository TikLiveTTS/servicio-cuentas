'use strict';

const { query } = require('../../db');
const { cargarConfig } = require('../ruleta/cargar-config');
const { sumaPesos } = require('../ruleta/sortear-ponderado');

/**
 * Estado publico del evento + lo que el usuario necesita para pintar la ruleta:
 * ventana, costo, probabilidades vigentes (se publican antes de gastar) y si
 * le queda tirada gratis.
 */
async function consultarEstado(userId, seasonId) {
  const { rows } = await query(
    `SELECT id, nombre, starts_at, ends_at, activa, now() BETWEEN starts_at AND ends_at AS en_ventana
       FROM seasons WHERE id = $1`,
    [seasonId]
  );
  const season = rows[0];
  if (!season) return null;

  const { version, config } = await cargarConfig({ query }, seasonId);
  const gratisUsadas = (await query(
    `SELECT count(*)::int AS n FROM season_spins WHERE user_id = $1 AND season_id = $2 AND gratis`,
    [userId, seasonId]
  )).rows[0].n;
  const total = sumaPesos(config.rewards);

  return {
    seasonId, nombre: season.nombre, startsAt: season.starts_at, endsAt: season.ends_at,
    activo: season.activa && season.en_ventana,
    configVersion: version,
    spinCost: config.spin_cost,
    giroGratisDisponible: gratisUsadas < config.free_spins_per_user,
    probabilidades: config.rewards.map((r) => ({ id: r.id, probabilidad: r.weight / total })),
  };
}

module.exports = { consultarEstado };
