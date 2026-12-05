import assert from 'node:assert/strict';
process.env.NEXT_PUBLIC_API_URL = 'http://localhost:4103';
const { api, ApiException } = await import('../lib/api.ts');
const session = await import('../lib/session.ts');
const { backendPath } = await import('../lib/transport.ts');
const { buyCeiling, marketSnapshot } = await import('../lib/market-state.ts');
let writes = 0;
globalThis.window = { localStorage: { setItem() { writes++; }, getItem() { throw Error('No storage reads'); } }, location: { pathname: '/hesabim', search: '', replace() {} } };
session.storeAuthSession({ user: { id: 'u', name: 'Test' }, accessToken: 'must-never-be-stored', expiresIn: 3600 });
assert.equal(session.getToken(), null); assert.equal(session.getSession().token, undefined); assert.equal(writes, 0);
const calls = [];
globalThis.fetch = async (url, options) => { calls.push({ url, ...options }); return Response.json({ tx: { hash: 'h', explorerUrl: 'https://example.invalid/tx' } }); };
for (const key of ['createPanel', 'createConnection', 'panelRule', 'connectionRule', 'buy', 'sell', 'claim', 'deposit', 'withdraw', 'retire', 'me', 'clock']) {
  await api[key === 'clock' ? 'getClock' : key]({ id: 'a/b', rule: { mode: 'off' } });
  const request = calls.at(-1);
  assert.equal(request.url, `/api/veri/${key}`); assert.equal(request.method, 'POST');
  assert.equal(request.credentials, 'same-origin'); assert.equal(request.headers.Authorization, undefined);
}
assert.deepEqual(backendPath('panelRule', { id: 'a/b', rule: { mode: 'manual' } }), { path: '/panels/a%2Fb/rule', method: 'PUT', body: { rule: { mode: 'manual' } } });
assert.equal(backendPath('priceHistory', { id: '3', range: '24h' }).path, '/markets/3/price-history?range=24h');
const chain = { wei: '1000000000000001', mon: 0.001000000000000001 };
assert.equal(buyCeiling(chain, 2, { wei: '1010000000000000', mon: 0.00101 }).wei, '1010000000000000');
assert.deepEqual(marketSnapshot({ supplyWh: 5, currentPrice: chain, projectedPrice: { mon: 2, wei: '2' }, projectedSupplyWh: 10 }), { supplyWh: 10, price: 2 });
globalThis.fetch = async () => Response.json({ error: { code: 'UNAUTHORIZED', message: 'Oturumun sona erdi.' } }, { status: 401 });
await assert.rejects(api.me(), e => e instanceof ApiException && e.status === 401); assert.equal(session.getSession(), null);
console.log('PASS: çerezli vekil taşıması, JS içinde JWT/storage yok, URI kodlama, kesin wei tavanı, zincir/öngörü ayrımı, 401');
