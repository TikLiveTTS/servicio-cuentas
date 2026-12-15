'use strict';

// Cliente REST de Polar: UNICA salida a api.polar.sh (lo exige
// test/polar-contrato.test.js). fetch nativo (Node >=18), timeout con
// AbortSignal, reintentos solo ante red/5xx (nunca ante 4xx).
//
// - Polar-Version fijada por config (POLAR_API_VERSION): sin el header Polar
//   sirve "Current" y el contrato cambia solo.
// - Un POST no se reintenta salvo que el caller diga `idempotent: true`:
//   reintentar un POST que llego a Polar pero perdio la respuesta duplica.
// - El OAT es un ORGANIZATION token: nunca se pasa organization_id en el body.

const config = require('../config');

const BASE = config.polarBaseUrl;
const VERSION = config.polarApiVersion;

async function polarFetch(path, { method = 'GET', body, retries, idempotent = false } = {}) {
  if (!config.polarApiKey) {
    const e = new Error('POLAR_API_KEY no configurado');
    e.code = 'polar_no_configurado';
    throw e;
  }
  const maxRetries = retries ?? (method === 'POST' && !idempotent ? 0 : 2);
  const opts = {
    method,
    headers: {
      Authorization: `Bearer ${config.polarApiKey}`,
      'Content-Type': 'application/json',
      'Polar-Version': VERSION,
    },
  };
  if (body !== undefined) opts.body = JSON.stringify(body);

  let lastErr;
  for (let intento = 0; intento <= maxRetries; intento++) {
    const t0 = Date.now();
    try {
      const res = await fetch(`${BASE}${path}`, { ...opts, signal: AbortSignal.timeout(8000) });
      const text = await res.text();
      console.log(`[polar] ${method} ${path.split('?')[0]} v=${VERSION} -> ${res.status} ${Date.now() - t0}ms`);
      const json = text ? JSON.parse(text) : null;
      if (res.ok) return json;
      if (res.status >= 400 && res.status < 500) {
        const e = new Error(`Polar ${res.status}: ${text}`);
        e.status = res.status;
        e.polar = json;
        // 404 con la version pedida: puede ser version retirada/desconocida, no solo recurso inexistente.
        if (res.status === 404 && /version/i.test(text)) e.code = 'polar_version_invalida';
        throw e;
      }
      lastErr = new Error(`Polar ${res.status}: ${text}`);
    } catch (err) {
      if (err.status && err.status < 500) throw err;
      lastErr = err;
    }
    await new Promise((r) => setTimeout(r, [500, 2000][intento] || 2000));
  }
  throw lastErr;
}

module.exports = { polarFetch, BASE, VERSION };
