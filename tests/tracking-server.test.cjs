'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createTrackingServer } = require('../deploy/tracking/server.cjs');

let server;
let baseUrl;

test.before(async () => {
  server = createTrackingServer();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  baseUrl = `http://127.0.0.1:${addr.port}`;
});

test.after(async () => {
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('GET /healthz returns ok status', async () => {
  const res = await fetch(`${baseUrl}/healthz`);
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.ok, true);
  assert.equal(body.service, 'wtrack-tracking');
});

test('static rewrites serve dashboard and courier pages with expected cache headers', async () => {
  for (const route of ['/', '/dashboard', '/kawan-lama']) {
    const res = await fetch(`${baseUrl}${route}`);
    assert.equal(res.status, 200, route);
    assert.match(res.headers.get('content-type') || '', /text\/html/);
    assert.equal(res.headers.get('cache-control'), 'public, max-age=0, must-revalidate');
  }

  for (const route of ['/kurir-eri', '/kurir-baihaqi']) {
    const res = await fetch(`${baseUrl}${route}`);
    assert.equal(res.status, 200, route);
    assert.match(res.headers.get('content-type') || '', /text\/html/);
  }
});

test('service worker and app-version headers match vercel.json', async () => {
  const sw = await fetch(`${baseUrl}/kurir-sw.js`);
  assert.equal(sw.status, 200);
  assert.equal(sw.headers.get('service-worker-allowed'), '/');

  const ver = await fetch(`${baseUrl}/assets/app-version.json`);
  assert.equal(ver.status, 200);
  assert.equal(ver.headers.get('cache-control'), 'no-store, max-age=0');
});

test('sensitive paths and traversal attempts return 404', async () => {
  for (const badPath of [
    '/api/delete-courier.js',
    '/config/courier-accounts.json',
    '/.git/HEAD',
    '/../package.json',
  ]) {
    const res = await fetch(`${baseUrl}${badPath}`);
    assert.equal(res.status, 404, badPath);
  }
});

test('API routes adapt query params and return structured errors', async () => {
  const proof = await fetch(`${baseUrl}/api/proof-photo?id=bad`);
  assert.equal(proof.status, 503);
  const proofBody = await proof.json();
  assert.ok(proofBody.error);

  const receipt = await fetch(`${baseUrl}/api/receipt-photo?source=https://evil.example/a.jpg`);
  assert.equal(receipt.status, 400);
  const receiptBody = await receipt.json();
  assert.ok(receiptBody.error);
});
