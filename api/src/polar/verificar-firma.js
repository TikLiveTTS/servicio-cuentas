'use strict';

// Verificacion de webhooks de Polar con standardwebhooks.
//
// Polar entrega el secret en dos formatos segun version:
//  - 'whsec_<base64>'  -> formato estandar, se pasa tal cual a new Webhook()
//  - 'polar_whs_<...>'  -> hay que base64-encodear el string ENTERO antes
//    (quirk documentado por Polar para ese formato)
// Requiere el body RAW (Buffer/string), no el JSON ya parseado.

const { Webhook } = require('standardwebhooks');
const config = require('../config');

// POLAR_WEBHOOK_SECRET admite varios secretos separados por coma: durante la
// migracion de api_version conviven dos endpoints de Polar (cada uno con su
// secret) y el servidor acepta el que firme bien.
let verificadores = null;
function getVerificadores() {
  const secret = config.polarWebhookSecret;
  if (!secret) {
    const e = new Error('POLAR_WEBHOOK_SECRET no configurado');
    e.code = 'polar_no_configurado';
    throw e;
  }
  if (!verificadores) {
    verificadores = secret.split(',').map((x) => x.trim()).filter(Boolean).map((s) =>
      new Webhook(s.startsWith('polar_whs_') ? Buffer.from(s, 'utf-8').toString('base64') : s)); // 'whsec_...' o base64 crudo
  }
  return verificadores;
}

// Devuelve el payload verificado (objeto) o lanza si ningun secreto valida.
function verificarFirma(rawBody, headers) {
  const body = Buffer.isBuffer(rawBody) ? rawBody.toString('utf-8') : String(rawBody);
  const hdrs = {};
  for (const [k, v] of Object.entries(headers || {})) {
    hdrs[k] = Array.isArray(v) ? v[0] : v;
  }
  let ultimoError;
  for (const wh of getVerificadores()) {
    try {
      return wh.verify(body, hdrs);
    } catch (err) {
      ultimoError = err;
    }
  }
  throw ultimoError;
}

module.exports = { verificarFirma };
