import assert from 'node:assert/strict';
const web = process.env.WEB_TEST_URL ?? 'http://localhost:4622';
let cookie = '';
const timeout = () => AbortSignal.timeout(25000);
async function call(key, body = {}, auth = false) {
  const res = await fetch(`${web}/api/${auth ? 'oturum' : 'veri'}/${key}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) },
    body: JSON.stringify(body), signal: timeout(),
  });
  const payload = await res.json();
  assert.equal(res.status, 200, `${key}: ${res.status} ${payload.error?.code ?? ''} ${payload.error?.message ?? ''}`);
  const setCookie = res.headers.get('set-cookie');
  if (setCookie && key === 'logout') {
    assert.match(setCookie, /Expires=Thu, 01 Jan 1970/i); cookie = '';
  } else if (setCookie) {
    assert.match(setCookie, /HttpOnly/i); assert.match(setCookie, /SameSite=Lax/i); assert.match(setCookie, /Path=\//i);
    assert.doesNotMatch(setCookie, /; Secure/i, 'Yerel HTTP çerezi Secure olmamalı');
    cookie = setCookie.split(';')[0];
  }
  assert.equal(payload.accessToken, undefined, 'JWT tarayıcı yanıtına verilmez');
  return payload;
}
const markets = (await call('markets')).markets;
assert.ok(markets.length > 0, 'Backend demo pazarları hazır olmalı');
assert.ok(markets.every(m => ['3', '5'].includes(m.id)), 'S-18 yalnız demo pazarları');
const market = markets[0];
const req = { name: 'GPD8 SSR testi', email: process.env.GPD8_TEST_EMAIL ?? `gpd8-${Date.now()}@example.invalid`, password: 'Gpd8-test-2026!' };
const registered = process.env.GPD8_REUSE ? await call('login', { email: req.email, password: req.password }, true) : await call('register', req, true);
assert.ok(registered.user.walletAddress);
assert.ok(!registered.gasFunding || registered.gasFunding.mon <= 0.05, 'Kayıt gaz bütçesi en çok 0,05 MON');
const loggedIn = await call('login', { email: req.email, password: req.password }, true);
assert.equal(loggedIn.user.id, registered.user.id);
assert.equal((await call('me')).user.id, registered.user.id);
const prior = process.env.GPD8_REUSE ? await call('user', { id: registered.user.id }) : null;
const panelName = prior?.panels[0]?.name ?? `GPD8 çatı ${Date.now()}`;
const panel = prior?.panels[0] ?? (await call('createPanel', { marketId: market.id, name: panelName, capacityKwp: 1,
  rule: { mode: 'manual', sellPercent: 0, minPrice: market.floor } })).panel;
const connection = prior?.connections[0] ?? (await call('createConnection', { marketId: market.id, name: 'GPD8 ev', kind: 'home',
  rule: { mode: 'off', maxPrice: market.cap, dailyBudget: { mon: 0.02, wei: '20000000000000000' }, deposit: { mon: 0, wei: '0' }, dailyTargetWh: 1000 } })).connection;
if (panel.rule.mode !== 'auto' || panel.rule.sellPercent !== 70) await call('panelRule', { id: panel.id, rule: { ...panel.rule, mode: 'auto', sellPercent: 70 } });
if (connection.rule.mode !== 'consumption') await call('connectionRule', { id: connection.id, rule: { ...connection.rule, mode: 'consumption' } });
const account = await call('user', { id: registered.user.id });
assert.ok(account.panels.some(p => p.id === panel.id && p.rule.sellPercent === 70));
assert.ok(account.connections.some(c => c.id === connection.id && c.rule.mode === 'consumption'));
for (const path of ['/hesabim/paneller', `/panel/${panel.id}`, '/hesabim', '/hesabim/baglantilar', `/baglanti/${connection.id}`, '/hesabim/pazar', '/hesabim/otomasyon', '/hesabim/sertifikalar', `/pazar/${market.id}`]) {
  const res = await fetch(web + path, { headers: { Cookie: cookie }, signal: timeout() });
  const html = await res.text();
  assert.equal(res.status, 200, `${path}: HTTP ${res.status}`);
  if (path === '/hesabim/paneller' || path === `/panel/${panel.id}`) {
    // Inspect visible server HTML, excluding RSC serialized scripts so a data prop alone cannot pass.
    const body = html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '');
    assert.ok(body.includes(panelName), `${path}: panel SSR gövdesinde görünmeli`);
    assert.ok(!body.includes('Henüz panelin yok'), 'Yanlış boş durum olmamalı');
  }
  const jwt = cookie.slice('gp_session='.length);
  if (html.includes(jwt)) {
    const at = html.indexOf(jwt);
    console.error('JWT leak context:', html.slice(Math.max(0, at - 100), at + jwt.length + 100).replaceAll(jwt, '[REDACTED]'));
  }
  assert.ok(!html.includes(jwt), 'JWT HTML içine sızmamalı');
}
const denied = await fetch(`${web}/hesabim/paneller`, { redirect: 'manual', signal: timeout() });
assert.equal(denied.status, 307); assert.match(denied.headers.get('location'), /^\/giris\?next=/);
const bad = await fetch(`${web}/api/veri/claim`, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: 'https://cross-site.invalid', Cookie: cookie }, body: JSON.stringify({ marketId: market.id }) });
assert.equal(bad.status, 403, 'Farklı origin üzerinden yazma engellenir');
await call('logout', {}, true);
console.log('PASS: mevcut/tek sentetik hesap, giriş, httpOnly çerez, /me, panel+bağlantı+kural, kullanıcı hesabı, 9 SSR rota, JWT sızıntısı ve CSRF kontrolü. Al/sat/deposit yok; kayıtta 0,05 MON gaz üst sınırı.');
