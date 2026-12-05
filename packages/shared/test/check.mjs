import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { API_ROUTES, priceAt, kwh, formatKwh, formatMon, formatTl } from '../src/index.ts';
const dir = new URL('../mocks/', import.meta.url);
const files = (await readdir(dir)).filter(f => f.endsWith('.json'));
const fixtures = Object.fromEntries(await Promise.all(files.map(async f => [f.slice(0, -5), JSON.parse(await readFile(new URL(f, dir), 'utf8'))])));
const number = v => assert.ok(Number.isFinite(v));
const text = v => assert.equal(typeof v, 'string');
const bool = v => assert.equal(typeof v, 'boolean');
const wh = v => assert.ok(Number.isSafeInteger(v) && v >= 0);
const integerString = v => { text(v); assert.match(v, /^\d+$/); };
const date = v => { text(v); assert.ok(Number.isFinite(Date.parse(v))); };
const oneOf = (...values) => v => assert.ok(values.includes(v), `${v} ∈ ${values}`);
const array = check => values => { assert.ok(Array.isArray(values)); values.forEach(check); };
const nullable = check => v => { if (v !== null) check(v); };
const shape = fields => value => {
  assert.ok(value && typeof value === 'object' && !Array.isArray(value));
  for (const [key, check] of Object.entries(fields)) {
    assert.ok(key in value, `Eksik alan: ${key}`);
    try { check(value[key]); } catch (error) { throw new Error(`${key}: ${error.message}`, { cause: error }); }
  }
  for (const key of Object.keys(value)) assert.ok(key === '_ornek' || key in fields, `Bilinmeyen alan: ${key}`);
};
const amount = shape({ wei: v => { integerString(v); }, mon: v => { number(v); assert.ok(v >= 0); } });
const tx = shape({ hash: v => assert.match(v, /^0xabc[0-9a-f]{61}$/), explorerUrl: text });
const publicUserFields = { id: text, name: text, walletAddress: v => assert.match(v, /^0x0[0-9a-f]{39}$/) };
const publicUser = shape(publicUserFields);
const user = shape({ ...publicUserFields, email: text, createdAt: date });
const sellRule = shape({ mode: oneOf('auto','manual'), sellPercent: v => { number(v); assert.ok(v >= 0 && v <= 100); }, minPrice: amount });
const buyRule = shape({ mode: oneOf('consumption','daily_target','off'), maxPrice: amount, dailyBudget: amount, deposit: amount, dailyTargetWh: wh });
const panel = shape({ id: text, chainId: integerString, userId: text, marketId: text, name: text, capacityKwp: number, meterAddress: text, approved: bool, rule: sellRule });
const connection = shape({ id: text, chainId: integerString, userId: text, marketId: text, name: text, kind: oneOf('home','shop','facility'), approved: bool, rule: buyRule });
const market = shape({ id: text, chainId: integerString, name: text, kind: oneOf('site','apartman','fabrika','osb'), manager: publicUser, refPrice: amount, refSupplyWh: wh, floor: amount, cap: amount, supplyWh: wh, currentPrice: amount, updatedAt: date });
const snapshot = shape({ marketId: text, at: date, supplyWh: wh, price: amount });
const reading = shape({ id: text, kind: oneOf('production','consumption'), sourceId: text, marketId: text, slot: date, wh, tx, blockNumber: integerString });
const trade = shape({ id: text, marketId: text, buyer: publicUser, wh, unitPrice: amount, total: amount, isAuto: bool, at: date, tx });
const share = shape({ userId: text, marketId: text, shares: integerString, totalShares: integerString, claimableIncome: amount });
const balance = shape({ marketId: text, wh });
const certificate = shape({ no: text, owner: publicUser, marketId: text, connectionId: nullable(text), wh, issuedAt: date, tx, originReadings: array(reading) });
const authFields = { accessToken: text, tokenType: oneOf('Bearer'), expiresIn: number, user };
const account = shape({ user, panels: array(panel), connections: array(connection), balances: array(balance), poolShares: array(share), recentTrades: array(trade), readings: array(reading), certificates: array(certificate) });
const marketDetail = shape({ market, panels: array(panel), connections: array(connection), priceHistory: array(snapshot), recentTrades: array(trade) });
const history = shape({ marketId: text, range: oneOf('24h'), points: array(snapshot) });
const eventData = {
  production: reading, consumption: reading,
  poolDeposit: shape({ userId: text, wh, poolShare: share, tx }),
  priceChanged: snapshot, trade, certificate,
  claim: shape({ userId: text, amount, tx })
};
const event = value => {
  shape({ id: text, type: oneOf(...Object.keys(eventData)), at: date, marketId: text, data: eventData[value.type] })(value);
  if (['production','consumption'].includes(value.type)) assert.equal(value.type, value.data.kind);
};
const checks = {
  clock: shape({ demoTime: date, slot: wh, dayIndex: wh, secondsPerSlot: v => { number(v); assert.ok(v > 0); }, running: bool, nextSettlementInSec: v => { number(v); assert.ok(v >= 0); } }),
  register: shape({ ...authFields, tx, gasFunding: amount }), login: shape(authFields),
  me: shape({ user }), markets: shape({ markets: array(market) }),
  market: marketDetail, priceHistory: history, user: account,
  createPanel: shape({ tx, panel }), createConnection: shape({ tx, connection }),
  panelRule: shape({ tx, panel }), connectionRule: shape({ tx, connection }),
  buy: shape({ tx, trade, balance }), sell: shape({ tx, poolShare: share, balance }),
  claim: shape({ tx, amount, poolShare: share }), deposit: shape({ tx, connection }),
  withdraw: shape({ tx, connection }), retire: shape({ tx, certificate, balance }),
  certificate: shape({ certificate }), events: shape({ events: array(event) }),
  error: shape({ error: shape({ code: text, message: text }) })
};
const names = { market: 'market.gunesli', priceHistory: 'price-history.gunesli', user: 'user.ayse', events: 'events.sample' };
for (const [name, route] of Object.entries(API_ROUTES)) {
  assert.ok(checks[name], `Uç doğrulaması eksik: ${name}`);
  assert.ok(fixtures[names[name] ?? name], `Uç örneği eksik: ${route.path}`);
}
function walk(value) {
  if (!value || typeof value !== 'object') return;
  assert.ok(!('password' in value || 'privateKey' in value || 'passwordHash' in value));
  if ('wei' in value) {
    amount(value);
    assert.ok(Math.abs(Number(BigInt(value.wei)) / 1e18 - value.mon) < 1e-12);
  }
  if ('explorerUrl' in value) {
    tx(value); assert.equal(value.explorerUrl, `https://testnet.monadvision.com/tx/${value.hash}`);
  }
  Object.values(value).forEach(walk);
}
for (const [name, value] of Object.entries(fixtures)) {
  assert.equal(value._ornek, true, name);
  const kind = name.startsWith('market.') ? 'market' : name.startsWith('price-history.') ? 'priceHistory' : name.startsWith('user.') ? 'user' : name === 'events.sample' ? 'events' : name;
  checks[kind](value); walk(value);
}
assert.equal(fixtures.markets.markets.length, 2);
for (const m of fixtures.markets.markets) {
  assert.equal(priceAt(m.refSupplyWh, m), m.refPrice.mon);
  assert.equal(priceAt(1, m), m.cap.mon);
  assert.equal(priceAt(0, m), m.cap.mon);
  assert.equal(priceAt(Number.MAX_SAFE_INTEGER, m), m.floor.mon);
  assert.equal(priceAt(m.supplyWh, m), m.currentPrice.mon);
  for (const invalid of [-1, NaN, Infinity, 0.5]) assert.throws(() => priceAt(invalid, m), RangeError);
  assert.throws(() => priceAt(1, { ...m, refSupplyWh: 0 }), RangeError);
  const points = fixtures[`price-history.${m.id}`].points;
  assert.equal(points.length, 96);
  points.forEach((p, i) => {
    assert.equal(p.marketId, m.id);
    assert.ok(Math.abs(p.price.mon - priceAt(p.supplyWh, m)) < 1e-12);
    if (i) assert.equal(Date.parse(p.at) - Date.parse(points[i-1].at), 900000);
  });
  const atHour = hour => points.find(p => new Date(p.at).getUTCHours() === hour - 3 && new Date(p.at).getUTCMinutes() === 0);
  assert.ok(atHour(8).price.mon > atHour(12).price.mon);
  assert.ok(atHour(19).price.mon > atHour(12).price.mon);
  assert.deepEqual(fixtures[`market.${m.id}`].priceHistory, points);
}
const accounts = ['ayse','mehmet','elif','can'].map(id => fixtures[`user.${id}`]);
assert.equal(accounts[0].panels.length, 2); assert.equal(accounts[0].connections.length, 0);
assert.equal(accounts[1].panels.length, 0); assert.equal(accounts[1].connections.length, 1);
assert.ok(accounts[2].panels.length && accounts[2].connections.length);
assert.equal(new Set(accounts[3].connections.map(c => c.marketId)).size, 2);
for (const a of accounts) {
  for (const source of [...a.panels, ...a.connections]) {
    assert.equal(source.userId, a.user.id);
    assert.ok(fixtures.markets.markets.some(m => m.id === source.marketId));
  }
  for (const t of a.recentTrades) assert.equal(t.total.mon, t.unitPrice.mon * kwh(t.wh));
}
assert.equal(new Set(fixtures['events.sample'].events.map(e => e.type)).size, 7);
assert.equal(fixtures.buy.tx.hash, fixtures.buy.trade.tx.hash);
assert.equal(fixtures.retire.tx.hash, fixtures.retire.certificate.tx.hash);
assert.equal(kwh(1500), 1.5); assert.equal(formatKwh(1500), '1,5 kWh');
assert.equal(formatMon({ wei: '1500000000000000000', mon: 1.5 }), '1,5 MON');
assert.match(formatTl(2, 35), /70,00/);
console.log(`PASS: ${Object.keys(API_ROUTES).length} uç, ${files.length} JSON; fiyat sınırları, 192 fiyat noktası, 4 kullanıcı, 7 SSE türü.`);
