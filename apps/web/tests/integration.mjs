import assert from 'node:assert/strict';
import { test } from 'node:test';
process.env.NEXT_PUBLIC_API_URL = 'http://localhost:4101';
const storage = new Map();
let redirected;
globalThis.window = {
  localStorage: { getItem: k => storage.get(k) ?? null, setItem: (k, v) => storage.set(k, v), removeItem: k => storage.delete(k) },
  location: { pathname: '/hesabim', search: '?tab=paneller', hash: '', replace: url => { redirected = url; } },
};
const { api, ApiException, errorMessage } = await import('../lib/api.ts');
const { subscribeEvents } = await import('../lib/events.ts');
const { registerAccount, signIn, validateSession, getSession, getToken, clearSession, setSession } = await import('../lib/session.ts');
await test('gerçek web-backend akışı', async t => {
const req = { name: 'GPD6 bağlantı testi', email: `gpd6-${Date.now()}@example.invalid`, password: 'Gpd6-test-2026!' };
const registered = await registerAccount(req);
assert.ok(registered.token && registered.user.walletAddress);
assert.equal(getSession().user.id, registered.user.id);
clearSession();
const signedIn = await signIn({ email: req.email, password: req.password });
assert.equal(signedIn.user.id, registered.user.id);
assert.equal((await validateSession()).user.id, registered.user.id);
assert.equal((await api.me()).user.email, req.email);
const { markets } = await api.markets();
assert.ok(markets.some(m => m.id === '1'));
assert.equal((await api.market('1')).market.id, '1');
assert.ok(Array.isArray((await api.priceHistory('1')).points));
await t.test('gerçek /users/:id hesabı', async () => {
  assert.equal((await api.user(signedIn.user.id)).user.id, signedIn.user.id);
});
await assert.rejects(api.login({ email: req.email, password: 'yanlis-sifre' }), e => e instanceof ApiException && e.status === 401 && /şifre/.test(errorMessage(e)));
assert.equal(getToken(), signedIn.token, 'Başarısız giriş açık oturumu kapatmaz');
await assert.rejects(api.register(req), e => e instanceof ApiException && e.status === 409 && /e-posta/.test(e.message));
// Bu lane'in fonlanmamış cüzdanı: zincir işlemi başarı taklidi yapmamalı.
await assert.rejects(api.createPanel({ marketId: '1', name: 'GPD6 test paneli', capacityKwp: 1,
  rule: { mode: 'manual', sellPercent: 0, minPrice: { mon: 0.0004, wei: '400000000000000' } } }),
  e => e instanceof ApiException && ['INSUFFICIENT_GAS', 'CHAIN_REJECTED', 'SPEND_LIMIT'].includes(e.code) && /gaz|Zincir|harcama sınırına/.test(errorMessage(e)));
await t.test('gerçek SSE bağlantısı ve iptali', async () => {
  await new Promise((resolve, reject) => {
    let stop;
    const timer = setTimeout(() => { stop?.(); reject(new Error('SSE bağlantısı açılmadı')); }, 1500);
    stop = subscribeEvents({ marketId: '1', onEvent: () => {}, onStatus: status => {
      if (status === 'live') { clearTimeout(timer); queueMicrotask(() => { stop(); resolve(); }); }
    } });
  });
});
setSession({ ...signedIn, token: 'invalid-jwt' });
await assert.rejects(api.me(), e => e instanceof ApiException && e.status === 401);
assert.equal(getSession(), null);
assert.equal(redirected, '/giris?next=%2Fhesabim%3Ftab%3Dpaneller');
console.log('PASS gerçek backend: kayıt, giriş, /me doğrulama, pazarlar, pazar/1, fiyat geçmişi, Türkçe 401/409, zincir yazma hatası, 401 oturum temizliği; /users sonucu ayrı testtedir');

});
