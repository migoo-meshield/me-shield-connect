import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { onRequest } from '../functions/api/lead-notify.js';

const source = fs.readFileSync(new URL('../functions/api/lead-notify.js', import.meta.url), 'utf8').split('\n').filter(l => !l.trim().startsWith('//')).join('\n');
const page = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');

test('the retired endpoint answers 410 to every method and sends nothing', async () => {
  const realFetch = globalThis.fetch; let calls = 0;
  globalThis.fetch = async () => { calls++; return new Response('{}'); };
  try {
    for (const method of ['POST', 'GET', 'OPTIONS']) {
      const res = await onRequest({ request: new Request('https://connect.meshieldfinancial.com/api/lead-notify', { method, body: method === 'POST' ? JSON.stringify({ FIRSTNAME: 'Synthetic Test', EMAIL: 'synthetic@example.invalid', SMS: '4075550123' }) : undefined }), env: { BREVO_API_KEY: 'synthetic-not-a-key' } });
      assert.equal(res.status, 410, method);
      assert.equal(res.headers.get('access-control-allow-origin'), null, 'no open CORS');
    }
    assert.equal(calls, 0, 'no outbound call (no Brevo email)');
  } finally { globalThis.fetch = realFetch; }
});

test('the file no longer reads the Brevo key or builds email', () => {
  assert.doesNotMatch(source, /context\.env|BREVO_API_KEY|api\.brevo\.com|htmlContent/);
});

test('the Connect page does not call the retired endpoint, it posts to /api/intake', () => {
  assert.doesNotMatch(page, /lead-notify/);
  assert.match(page, /https:\/\/meshieldfinancial\.com\/api\/intake/);
});
