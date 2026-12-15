'use strict';

/** Clave de idempotencia del cliente: un UUID por intento (8-100 caracteres seguros). */
const claveValida = (clave) => typeof clave === 'string' && /^[\w-]{8,100}$/.test(clave);

module.exports = { claveValida };
