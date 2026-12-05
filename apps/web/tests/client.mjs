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

// GPD20: auth success performs a document navigation, independent of the RSC cache.
const navigations = [];
window.location = { pathname: '/giris', search: '?next=%2Fpanel%2Fyeni%3Fpazar%3D1', assign: path => navigations.push(path) };
globalThis.fetch = async () => Response.json({ user: { id: 'u', name: 'Test' } });
session.storeAuthSession(await api.login({ email: 'test@example.invalid', password: 'test' }));
assert.deepEqual(navigations, ['/panel/yeni?pazar=1']);
for (const next of ['', '//evil.invalid', '/\\evil.invalid', '/giris?next=/giris', '/kayit', '/x/../giris', '/\nother']) {
  assert.equal(session.authDestination(`?next=${encodeURIComponent(next)}`), '/hesabim');
}
window.location.pathname = '/pazarlar';
session.storeAuthSession({ user: { id: 'u' } });
assert.equal(navigations.length, 1, 'Refreshing another page must not navigate');
for (const key of ['login', 'register']) {
  globalThis.fetch = async () => Response.json({ error: { code: 'BAD_CREDENTIALS', message: 'Hatalı bilgi.' } }, { status: 401 });
  await assert.rejects(api[key]({}), e => e.status === 401 && e.message === 'Hatalı bilgi.');
  const originalSetTimeout = globalThis.setTimeout;
  const originalClearTimeout = globalThis.clearTimeout;
  let cleared = false;
  try {
    globalThis.setTimeout = (callback, ms) => { assert.equal(ms, 30_000); queueMicrotask(callback); return 123; };
    globalThis.clearTimeout = timer => { assert.equal(timer, 123); cleared = true; };
    globalThis.fetch = async (_url, options) => new Promise((_resolve, reject) => {
      options.signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')), { once: true });
    });
    await assert.rejects(api[key]({}), e => e instanceof ApiException && e.code === 'TIMEOUT' && /Tekrar dene|tekrar dene/.test(e.message));
    assert.equal(cleared, true);
  } finally {
    globalThis.setTimeout = originalSetTimeout;
    globalThis.clearTimeout = originalClearTimeout;
  }
}
console.log('PASS: GPD20 tam sayfa giriş, güvenli next, giriş/kayıt hatası ve 30 sn zaman aşımı');

// GPD22: solar estimate, demo ticks, capacity scaling and local midnight.
const { estimatedProduction } = await import('../lib/estimated-production.ts');
const morning = estimatedProduction(5, '2026-12-05T06:30:00+03:00');
assert.equal(morning.totalWh, 0);
const noon = estimatedProduction(5, '2026-12-05T12:45:00+03:00');
assert.ok(Math.abs(noon.slots[50] - 1000) < 0.00001);
assert.equal(noon.slots[51], 0, 'Future slots stay empty');
assert.ok(estimatedProduction(5, '2026-12-05T13:00:00+03:00').totalWh > noon.totalWh);
assert.equal(estimatedProduction(10, '2026-12-05T12:45:00+03:00').totalWh, noon.totalWh * 2);
assert.equal(estimatedProduction(5, '2026-12-05T19:00:00+03:00').totalWh, estimatedProduction(5, '2026-12-05T23:45:00+03:00').totalWh);
assert.equal(estimatedProduction(5, '2026-12-05T21:00:00Z').totalWh, 0);
assert.equal(estimatedProduction(5, 'invalid').day, null);
window.location = { pathname: '/panel/yeni', assign: path => navigations.push(path) };
globalThis.fetch = async () => Response.json({ panel: { id: 'new' } });
await api.createPanel({});
assert.equal(navigations.at(-1), '/hesabim/paneller');
const beforeFailure = navigations.length;
globalThis.fetch = async () => Response.json({ error: { code: 'INVALID', message: 'Hata' } }, { status: 400 });
await assert.rejects(api.createPanel({}));
assert.equal(navigations.length, beforeFailure);
console.log('PASS: GPD22 tahmini üretim, demo saati, kapasite, gece ve başarılı panel yönlendirmesi');
