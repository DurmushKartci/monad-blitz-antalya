import assert from 'node:assert/strict';
import { formatPoolShare } from '../lib/format.ts';
import { middleware } from '../lib/route-guard.ts';
import { NextRequest } from 'next/server';

assert.equal(formatPoolShare('124', '1000', 62900), 'Havuz payın: %12,4 · ≈ 7,8 kWh');
assert.equal(formatPoolShare('0', '135024884325396820000000', 1000), 'Bu pazarda havuz payın yok');
assert.equal(formatPoolShare('10', '0', 1000), 'Bu pazarda havuz payın yok');
assert.equal(formatPoolShare('invalid', '100', 1000), 'Bu pazarda havuz payın yok');
assert.equal(formatPoolShare('135024884325396820000000', '270049768650793640000000', 15600), 'Havuz payın: %50 · ≈ 7,8 kWh');
assert.equal(formatPoolShare('1', '1', 0), 'Havuz payın: %100 · ≈ 0 kWh');
for (const path of ['/hesabim', '/hesabim/pazar', '/panel/yeni', '/baglanti/42?sekme=kural']) {
  const response = middleware(new NextRequest(`https://example.test${path}`));
  const location = new URL(response.headers.get('location'));
  assert.equal(location.pathname, '/giris');
  assert.equal(location.searchParams.get('next'), path);
  const signedIn = middleware(new NextRequest(`https://example.test${path}`, { headers: { cookie: 'gp_session=test' } }));
  assert.equal(signedIn.headers.get('location'), null);
}
for (const path of ['/pazar/42', '/giris', '/paneller', '/hesabim-benzeri']) {
  assert.equal(middleware(new NextRequest(`https://example.test${path}`)).headers.get('location'), null);
}
console.log('PASS GPD14: pool share percentage/kWh, huge integers, empty pool/share, protected routes and next query');
