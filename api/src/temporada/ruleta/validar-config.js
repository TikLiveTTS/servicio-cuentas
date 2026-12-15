'use strict';

const { ConfigInvalidaError } = require('./errores');

const SUMA_RULETA = 10000;
const CATEGORIAS_DUPLICADO = ['meme', 'wallpaper', 'overlay', 'no_ads'];
const esEnteroPositivo = (n) => Number.isInteger(n) && n > 0;

function validarPesos(nombre, lista, sumaEsperada) {
  if (!Array.isArray(lista) || !lista.length) throw new ConfigInvalidaError(`${nombre} vacio`);
  if (!lista.every((r) => r.id && esEnteroPositivo(r.weight))) throw new ConfigInvalidaError(`${nombre}: cada premio necesita id y peso entero positivo`);
  const suma = lista.reduce((acc, r) => acc + r.weight, 0);
  if (sumaEsperada && suma !== sumaEsperada) throw new ConfigInvalidaError(`${nombre}: los pesos suman ${suma}, deben sumar ${sumaEsperada}`);
}

/** Valida la config ANTES de usarla (al leerla): una config rota nunca llega a sortear. */
function validarConfig(config) {
  if (!esEnteroPositivo(config.spin_cost)) throw new ConfigInvalidaError('spin_cost debe ser entero positivo');
  if (!Number.isInteger(config.free_spins_per_user) || config.free_spins_per_user < 0) throw new ConfigInvalidaError('free_spins_per_user invalido');

  if (config.welcome_coins !== undefined && (!Number.isInteger(config.welcome_coins) || config.welcome_coins < 0)) throw new ConfigInvalidaError('welcome_coins invalido');

  validarPesos('rewards', config.rewards, SUMA_RULETA);
  for (const r of config.rewards) {
    const esCoins = esEnteroPositivo(r.amount);
    const esPro = esEnteroPositivo(r.months);
    if (!esCoins && !esPro && r.id !== 'mystery_ball') throw new ConfigInvalidaError(`premio ${r.id} sin amount, months ni ser mystery_ball`);
  }

  const mystery = config.mystery_ball || {};
  validarPesos('mystery_ball.rewards', mystery.rewards);
  for (const r of mystery.rewards) {
    if (r.id === 'no_ads') {
      if (!esEnteroPositivo(r.months)) throw new ConfigInvalidaError('no_ads necesita months');
      continue;
    }
    const items = mystery.items?.[r.id];
    if (!esEnteroPositivo(r.variants) || !Array.isArray(items) || items.length !== r.variants) {
      throw new ConfigInvalidaError(`mystery_ball: ${r.id} necesita items con exactamente ${r.variants} ids`);
    }
  }

  const conDuplicado = [...CATEGORIAS_DUPLICADO, ...config.rewards.filter((r) => r.months).map((r) => r.id)];
  for (const cat of conDuplicado) {
    if (!Number.isInteger(config.duplicate_coins?.[cat]) || config.duplicate_coins[cat] < 0) {
      throw new ConfigInvalidaError(`duplicate_coins.${cat} debe ser entero >= 0`);
    }
  }
  return config;
}

module.exports = { validarConfig, SUMA_RULETA };
