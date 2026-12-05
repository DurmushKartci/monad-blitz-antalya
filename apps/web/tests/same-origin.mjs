import assert from 'node:assert/strict';
import { NextRequest } from 'next/server';
import { checkSameOrigin, requestProtocol } from '../lib/same-origin.ts';

const origin = 'https://gunespayi.zeynepsalan.com.tr';
const headers = { origin, host: 'internal:3000', 'x-forwarded-host': 'gunespayi.zeynepsalan.com.tr, other.test', 'x-forwarded-proto': 'https, http' };
const request = (extra = {}) => new NextRequest('http://internal:3000/api/oturum/login', { headers: { ...headers, ...extra } });
const previous = process.env.APP_ORIGIN;
try {
  delete process.env.APP_ORIGIN;
  assert.equal(checkSameOrigin(request()), null);
  assert.equal(requestProtocol(request()), 'https');
  assert.equal(checkSameOrigin(request({ origin: 'https://other.test' }))?.status, 403);
  assert.equal(checkSameOrigin(request({ 'sec-fetch-site': 'cross-site' }))?.status, 403);
  process.env.APP_ORIGIN = 'https://first.test, https://allowed.test';
  assert.equal(checkSameOrigin(request({ origin: 'https://allowed.test' })), null);
  assert.equal(checkSameOrigin(request({ origin: 'https://allowed.test', 'sec-fetch-site': 'cross-site' }))?.status, 403);
  const direct = new NextRequest('http://localhost:3000/api/veri/me', { headers: { origin: 'http://localhost:3000', host: 'localhost:3000' } });
  assert.equal(checkSameOrigin(direct), null);
  assert.equal(requestProtocol(direct), 'http');
  assert.equal(checkSameOrigin(new NextRequest('http://internal:3000/api/olaylar')), null);
} finally {
  if (previous === undefined) delete process.env.APP_ORIGIN;
  else process.env.APP_ORIGIN = previous;
}
console.log('PASS GPD16: forwarded origin/protocol, forbidden origin/cross-site, APP_ORIGIN and direct fallback');
