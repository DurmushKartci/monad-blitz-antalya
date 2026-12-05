import assert from 'node:assert/strict';
process.env.NEXT_PUBLIC_API_URL = 'http://localhost:4101';
const storage = new Map();
let redirected;
globalThis.window = {
  localStorage: { getItem: k => storage.get(k) ?? null, setItem: (k, v) => storage.set(k, v), removeItem: k => storage.delete(k) },
  location: { pathname: '/pazar/1', search: '', hash: '', replace: url => { redirected = url; } },
};
const { api, getClock, ApiException } = await import('../lib/api.ts');
const session = await import('../lib/session.ts');
const { subscribeEvents, readDemoTick } = await import('../lib/events.ts');
const user = { id: 'test', name: 'Test', email: 'test@example.invalid', walletAddress: '0x0' };
const active = { token: 'sentetik-jwt', user, expiresAt: Date.now() + 60_000 };
session.setSession(active);
const requests = [];
const tx = { hash: '0x123', explorerUrl: 'https://testnet.monadvision.com/tx/0x123' };
globalThis.fetch = async (url, options) => {
  requests.push({ url, ...options });
  return Response.json({ tx });
};
const clock = { demoTime: '2026-12-05T12:00:00.000Z', slot: 48, dayIndex: 0, secondsPerSlot: 1, running: true, nextSettlementInSec: 20 };
const projectedMarket = { id: '1', chainPrice: { mon: 1, wei: '1000000000000000000' }, projectedPrice: { mon: 2, wei: '2000000000000000000' }, chainSupplyWh: 10, projectedSupplyWh: 5 };
const tick = { id: '9:2', type: 'tick', at: clock.demoTime, marketId: 'global', data: { clock, markets: [projectedMarket] } };
const demoStopped = { id: '9:3', type: 'demoStopped', at: clock.demoTime, marketId: 'global', data: { reason: 'SPEND_LIMIT' } };
globalThis.fetch = async (url, options) => {
  requests.push({ url, ...options });
  return Response.json(clock);
};
assert.deepEqual(await getClock(), clock);
assert.equal(requests.at(-1).url, 'http://localhost:4101/clock');
assert.equal(requests.at(-1).method, 'GET');
assert.equal(requests.at(-1).body, undefined);
assert.deepEqual(readDemoTick(tick, '1'), { clock, market: projectedMarket });
assert.equal(readDemoTick(tick, 'missing').market, undefined);
globalThis.fetch = async (url, options) => {
  requests.push({ url, ...options });
  return Response.json({ tx });
};
const rule = { mode: 'manual' };
for (const [key, req, method, path] of [
  ['createPanel', { marketId: '1', name: 'Panel', capacityKwp: 1, rule }, 'POST', '/panels'],
  ['createConnection', { marketId: '1', name: 'Ev', kind: 'home', rule }, 'POST', '/connections'],
  ['panelRule', { id: 'a/b', rule }, 'PUT', '/panels/a%2Fb/rule'],
  ['connectionRule', { id: 'a/b', rule }, 'PUT', '/connections/a%2Fb/rule'],
  ['buy', { marketId: '1', wh: 1, maxUnitPrice: { mon: 0.001, wei: '1' } }, 'POST', '/buy'],
  ['sell', { marketId: '1', wh: 1 }, 'POST', '/sell'],
  ['claim', { marketId: '1' }, 'POST', '/claim'],
  ['deposit', { connectionId: '1', amount: { mon: 1, wei: '1' } }, 'POST', '/deposit'],
  ['withdraw', { connectionId: '1', amount: { mon: 1, wei: '1' } }, 'POST', '/withdraw'],
  ['retire', { marketId: '1', wh: 1 }, 'POST', '/retire'],
]) {
  assert.deepEqual((await api[key](req)).tx, tx);
  const sent = requests.at(-1);
  assert.equal(sent.url, `http://localhost:4101${path}`);
  assert.equal(sent.method, method);
  assert.equal(sent.headers.Authorization, 'Bearer sentetik-jwt');
  const { id, ...body } = req;
  assert.deepEqual(JSON.parse(sent.body), body);
}
// localStorage kapalı olduğunda bellek oturumu; SSR'da pencere erişimi yok.
window.localStorage.setItem = () => { throw new Error('kapalı'); };
session.setSession(active);
assert.equal(session.getToken(), active.token);
const browser = globalThis.window;
delete globalThis.window;
assert.equal(session.getSession(), null);
session.setSession(active);
globalThis.window = browser;
session.setSession({ ...active, expiresAt: Date.now() - 1 });
assert.equal(session.getSession(), null);
session.setSession(active);
session.handleUnauthorized('eski-jwt');
assert.equal(session.getToken(), active.token);
globalThis.fetch = async () => Response.json({ error: { code: 'UNAUTHORIZED', message: 'Oturum geçersiz.' } }, { status: 401 });
await assert.rejects(api.me(), e => e instanceof ApiException && e.status === 401);
assert.equal(session.getSession(), null);
assert.equal(redirected, undefined, 'Herkese açık pazar girişe yönlenmez');
for (const p of ['/hesabim', '/hesabim/paneller', '/panel/yeni', '/baglanti/1']) assert.ok(session.isProtectedPath(p));
for (const p of ['/', '/pazarlar', '/pazar/1', '/sertifika/1', '/giris', '/kayit', '/panelim']) assert.ok(!session.isProtectedPath(p));
// SSE: parçalı/multiline çerçeve, tick ayrımı, yanlış pazar filtresi, Last-Event-ID ve kapanış.
let connections = 0;
let cancelCount = 0;
const seen = [], ticks = [], stops = [], statuses = [];
const encode = new TextEncoder();
globalThis.fetch = async (url, opts) => {
  connections++;
  assert.equal(url, 'http://localhost:4101/events?marketId=1');
  if (connections === 2) assert.equal(opts.headers['Last-Event-ID'], '9:3');
  return new Response(new ReadableStream({
    start(c) {
      if (connections === 1) {
        const event = JSON.stringify({ id: '9:1', type: 'priceChanged', marketId: '1', data: {} });
        c.enqueue(encode.encode(`id: 9:1\r\ndata: ${event.slice(0, 10)}`));
        c.enqueue(encode.encode(`${event.slice(10)}\r\n\r\ndata: broken\n\n`));
        c.enqueue(encode.encode('data: {"id":"other","type":"trade","marketId":"2","data":{}}\n\n'));
        c.enqueue(encode.encode(`id: 9:2\ndata: ${JSON.stringify(tick)}\n\n`));
        c.enqueue(encode.encode(`id: 9:3\ndata: ${JSON.stringify(demoStopped)}\n\n`));
        c.close();
      } else opts.signal.addEventListener('abort', () => c.error(new DOMException('Aborted', 'AbortError')), { once: true });
    }, cancel() { cancelCount++; },
  }), { headers: { 'Content-Type': 'text/event-stream' } });
};
const stop = subscribeEvents({ marketId: '1', onEvent: e => seen.push(e), onTick: e => ticks.push(e), onDemoStopped: e => stops.push(e), onStatus: s => statuses.push(s) });
await new Promise(resolve => setTimeout(resolve, 3150));
stop();
await new Promise(resolve => setTimeout(resolve, 10));
assert.equal(connections, 2);
assert.deepEqual(seen.map(e => e.id), ['9:1', '9:2', '9:3']);
assert.deepEqual(ticks, [tick]);
assert.deepEqual(stops, [demoStopped]);
assert.deepEqual(statuses, ['live', 'off', 'live']);
console.log('PASS istemci: 10 yazma ucu, rule zarfı, tx bağlantısı, SSR/bellek/süre, 401, koruma, SSE parçalama/tick/filtre/yeniden bağlanma/iptal');
