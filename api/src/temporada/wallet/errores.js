'use strict';

class SaldoInsuficienteError extends Error {
  constructor(disponible, requerido) {
    super(`Saldo insuficiente: hay ${disponible}, se necesitan ${requerido}`);
    this.code = 'saldo_insuficiente';
    this.disponible = disponible;
    this.requerido = requerido;
  }
}

module.exports = { SaldoInsuficienteError };
