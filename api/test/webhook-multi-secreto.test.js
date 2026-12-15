'use strict';

// POLAR_WEBHOOK_SECRET con dos secretos (migracion de api_version): valida
// cualquiera de los dos y rechaza un tercero.

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { Webhook } = require('standardwebhooks');

const VIEJO = 'polar_whs_secretoviejo';
const NUEVO = 'whsec_' + Buffer.from('secreto-nuevo-de-polar-32bytes!!').toString('base64');
process.env.POSTGRES_URL ||= 'postgresql://x:x@127.0.0.1:1/x';
process.env.SESSION_SECRET ||= 'test-session-secret-0123456789';
process.env.POLAR_WEBHOOK_SECRET = `${VIEJO}, ${NUEVO}`;
const { verificarFirma } = require('../src/polar/verificar-firma');

function firmar(wh, body) {
  const id = 'msg_1', ts = new Date();
  return { 'webhook-id': id, 'webhook-timestamp': String(Math.floor(ts.getTime() / 1000)), 'webhook-signature': wh.sign(id, ts, body) };
}
const body = JSON.stringify({ type: 'subscription.updated', data: { id: 's1' } });

test('acepta el secreto viejo (polar_whs_) y el nuevo (whsec_)', () => {
  const viejo = new Webhook(Buffer.from(VIEJO, 'utf-8').toString('base64'));
  assert.equal(verificarFirma(body, firmar(viejo, body)).type, 'subscription.updated');
  assert.equal(verificarFirma(body, firmar(new Webhook(NUEVO), body)).type, 'subscription.updated');
});

test('rechaza una firma de un tercer secreto', () => {
  const ajeno = new Webhook('whsec_' + Buffer.from('otro-secreto-cualquiera-32bytes!').toString('base64'));
  assert.throws(() => verificarFirma(body, firmar(ajeno, body)));
});
