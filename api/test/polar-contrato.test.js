'use strict';

// Contrato de la capa Polar: nadie fuera de polar/cliente.js habla con
// api.polar.sh, y cada request lleva Polar-Version (si no, la API flota).

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

process.env.POSTGRES_URL ||= 'postgresql://x:x@127.0.0.1:1/x';
process.env.SESSION_SECRET ||= 'test-session-secret-0123456789';
process.env.POLAR_API_KEY = 'test-key';

function archivosJs(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? archivosJs(path.join(dir, e.name)) : e.name.endsWith('.js') ? [path.join(dir, e.name)] : []);
}

test('solo polar/cliente.js menciona polar.sh o usa fetch hacia Polar', () => {
  const src = path.join(__dirname, '..', 'src');
  const fuera = archivosJs(src).filter((f) => !/(polar[\\/]cliente|config)\.js$/.test(f) && /polar\.sh/.test(fs.readFileSync(f, 'utf8')));
  assert.deepEqual(fuera, []);
});

test('polarFetch manda Polar-Version, no reintenta un POST y reintenta un GET', async () => {
  const { polarFetch, VERSION } = require('../src/polar/cliente');
  assert.match(VERSION, /^\d{4}-\d{2}$/);
  const llamadas = [];
  const real = global.fetch;
  global.fetch = async (url, opts) => {
    llamadas.push({ url, method: opts.method, version: opts.headers['Polar-Version'] });
    return { ok: false, status: 503, text: async () => 'down' };
  };
  try {
    await assert.rejects(polarFetch('/checkouts', { method: 'POST', body: {} }));
    assert.equal(llamadas.length, 1);
    llamadas.length = 0;
    await assert.rejects(polarFetch('/subscriptions/x', { retries: 1 }));
    assert.equal(llamadas.length, 2);
  } finally {
    global.fetch = real;
  }
  assert.ok(llamadas.every((l) => l.version === VERSION));
});
