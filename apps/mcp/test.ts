import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer as createHttpServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { ApiClient } from './client.ts';
import { createServer } from './tools.ts';

const fixture = async (name: string) => JSON.parse(await readFile(new URL(`../../packages/shared/mocks/${name}.json`, import.meta.url), 'utf8'));
async function connect(api: ApiClient) {
  const server = createServer(api);
  const client = new Client({ name: 'test', version: '1' });
  const [ct, st] = InMemoryTransport.createLinkedPair();
  await server.connect(st); await client.connect(ct);
  return { client, close: async () => { await client.close(); await server.close(); } };
}
function data(r: Awaited<ReturnType<Client['callTool']>>) {
  assert.equal(r.isError, undefined, JSON.stringify(r.content));
  assert.ok(r.structuredContent);
  return r.structuredContent as Record<string, any>;
}
function text(r: Awaited<ReturnType<Client['callTool']>>) { return (r.content as { text: string }[]).map(c => c.text).join('\n'); }

test('HTTP sahtesiyle yedi araç, yetki, birimler, hatalar ve sır koruması', async t => {
  const markets = await fixture('markets');
  const market = await fixture('market.gunesli');
  const history = await fixture('price-history.gunesli');
  const account = await fixture('user.ayse');
  account.connections = (await fixture('user.mehmet')).connections.map((c: any) => ({ ...c, userId: account.user.id }));
  const certificate = await fixture('certificate');
  const login = await fixture('login');
  const clock = { demoTime: '2026-12-05T12:00:00.000Z', dayIndex: 0, slot: 20, secondsPerSlot: 1, running: true, nextSettlementInSec: 12 };
  const m = markets.markets[0]; m.chainPrice = m.currentPrice; m.projectedPrice = { mon: 0.125, wei: '125000000000000000' };
  market.market = m;
  history.points.push({ ...history.points[0], projected: true, price: { mon: 0.0123, wei: '12300000000000000' } });
  const calls: { method?: string; url?: string }[] = [];
  let loginCount = 0;
  let failLogin = false;
  let expireAccount = false;
  const server = createHttpServer(async (req, res) => {
    calls.push({ method: req.method, url: req.url });
    res.setHeader('Content-Type', 'application/json');
    const send = (value: unknown) => res.end(JSON.stringify(value));
    if (req.url === '/auth/login') {
      loginCount++;
      let body = ''; for await (const c of req) body += c;
      assert.deepEqual(JSON.parse(body), { email: 'demo@example.test', password: 'synthetic-secret' });
      if (failLogin) { res.statusCode = 401; return send({ error: { message: 'synthetic-secret secret-token' } }); }
      return send({ ...login, accessToken: 'secret-token', expiresIn: 3600 });
    }
    if (req.url === `/users/${login.user.id}`) {
      assert.equal(req.headers.authorization, 'Bearer secret-token');
      if (expireAccount) { res.statusCode = 401; return send({}); }
      return send(account);
    }
    if (req.url === '/markets') return send(markets);
    if (req.url === `/markets/${m.id}`) return send(market);
    if (req.url === `/markets/${m.id}/price-history?range=24h`) return send(history);
    if (req.url === '/clock') return send(clock);
    if (req.url === `/certificates/${certificate.certificate.no}`) return send(certificate);
    res.statusCode = 404; send({ error: { message: 'not found' } });
  });
  // Loopback only, ephemeral port, always closed; no remote network calls.
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address(); assert.ok(addr && typeof addr !== 'string');
  const url = `http://127.0.0.1:${addr.port}`;
  const s = await connect(new ApiClient({ url, email: 'demo@example.test', password: 'synthetic-secret' }));
  const publicSession = await connect(new ApiClient({ url }));
  try {
    const tools = await s.client.listTools();
    assert.equal(tools.tools.length, 7);
    assert.ok(tools.tools.every(tool => tool.annotations?.readOnlyHint));
    await t.test('pazarlari_listele fiyatları ayırır ve Wh yerine kWh verir', async () => {
      const r = await s.client.callTool({ name: 'pazarlari_listele', arguments: {} });
      assert.equal(data(r).pazarlar[0].havuzKwh, m.supplyWh / 1000);
      assert.equal(data(r).pazarlar[0].ongorulenFiyat.mon, 0.125);
      assert.match(text(r), /zincir.*öngörü.*kWh/);
    });
    await t.test('pazar_ozeti gerçek geçmişi, extrema ve gezgin bağlantısını gösterir', async () => {
      const r = await s.client.callTool({ name: 'pazar_ozeti', arguments: { pazar_no: m.id } });
      const d = data(r);
      assert.equal(d.son24DemoSaat, null);
      assert.equal(d.son24GercekSaat.enDusuk.price.mon, Math.min(...history.points.filter((p: any) => !p.projected).map((p: any) => p.price.mon)));
      assert.match(text(r), /demo saati.*belirlenemiyor/s);
      if (market.recentTrades.length) assert.ok(text(r).includes(market.recentTrades[0].tx.explorerUrl));
    });
    await t.test('demo_saati çalışıyor ve durmuş durumunu korur', async () => {
      assert.equal(data(await s.client.callTool({ name: 'demo_saati' })).nextSettlementInSec, 12);
      clock.running = false;
      assert.match(text(await s.client.callTool({ name: 'demo_saati' })), /Duraklatılmış/);
    });
    await t.test('hesabim tek login kullanır, eksik pending sıfır diye uydurulmaz', async () => {
      const r = await s.client.callTool({ name: 'hesabim' });
      assert.equal(data(r).paneller.length, account.panels.length);
      assert.equal(data(r).bekleyenUretimKwh, null);
      assert.match(text(r), /çekilebilir gelir/);
      assert.ok(!JSON.stringify(r).includes('secret-token'));
      assert.ok(!JSON.stringify(r).includes('synthetic-secret'));
    });
    await t.test('kurallari_acikla panel, bağlantı ve bulunamayan sahipliği kontrol eder', async () => {
      for (const [tur, asset] of [['panel', account.panels[0]], ['baglanti', account.connections[0]]] as const) {
        const r = await s.client.callTool({ name: 'kurallari_acikla', arguments: { tur, no: asset.id } });
        assert.deepEqual(data(r).kural, asset.rule);
        assert.match(text(r), /sunucu bile.*aşamaz/);
      }
      assert.equal(loginCount, 1);
      assert.equal((await s.client.callTool({ name: 'kurallari_acikla', arguments: { tur: 'panel', no: '9999' } })).isError, true);
    });
    await t.test('sertifika_dogrula mevcut ve 404 sertifikaları ayırır', async () => {
      const r = await s.client.callTool({ name: 'sertifika_dogrula', arguments: { no: certificate.certificate.no } });
      assert.equal(data(r).bulundu, true);
      assert.ok(text(r).includes(certificate.certificate.tx.explorerUrl));
      const absent = await s.client.callTool({ name: 'sertifika_dogrula', arguments: { no: '9999' } });
      assert.equal(data(absent).bulundu, false); assert.match(text(absent), /bulunamadı/);
    });
    await t.test('ne_zaman_alayim öngörüleri zincirden ayırır ve saat uydurmaz', async () => {
      const r = await s.client.callTool({ name: 'ne_zaman_alayim', arguments: { pazar_no: m.id } });
      assert.equal(data(r).gozlenenEnDusukOngoru.price.mon, 0.0123);
      assert.equal(data(r).onerilenDemoSaati, null);
      assert.match(text(r), /Yatırım tavsiyesi değildir.*testnet/);
      history.points = [];
      assert.equal(data(await s.client.callTool({ name: 'ne_zaman_alayim', arguments: { pazar_no: m.id } })).gozlenenEnDusukOngoru, null);
    });
    await t.test('girişsiz özel araç reddedilir, açık araç çalışır', async () => {
      assert.equal((await publicSession.client.callTool({ name: 'hesabim' })).isError, true);
      data(await publicSession.client.callTool({ name: 'demo_saati' }));
      const invalid = await s.client.callTool({ name: 'pazar_ozeti', arguments: { pazar_no: '../auth/login' } });
      assert.equal(invalid.isError, true);
    });
    await t.test('süresi dolan oturum temizlenir, login hatası sır yansıtmaz', async () => {
      expireAccount = true;
      assert.equal((await s.client.callTool({ name: 'hesabim' })).isError, true);
      failLogin = true;
      const r = await s.client.callTool({ name: 'hesabim' });
      assert.equal(r.isError, true);
      assert.ok(!JSON.stringify(r).includes('synthetic-secret'));
      assert.ok(!JSON.stringify(r).includes('secret-token'));
    });
    assert.ok(calls.every(c => c.method === 'GET' || (c.method === 'POST' && c.url === '/auth/login')));
  } finally { await s.close(); await publicSession.close(); server.closeAllConnections(); await new Promise<void>(resolve => server.close(() => resolve())); }
});

test('stdio build başlar, protokol üzerinden araçları listeler ve kapanır', async () => {
  const client = new Client({ name: 'stdio-test', version: '1' });
  const transport = new StdioClientTransport({ command: process.execPath, args: [new URL('dist/index.js', import.meta.url).pathname], env: { PATH: process.env.PATH ?? '' } });
  try { await client.connect(transport); assert.equal((await client.listTools()).tools.length, 7); }
  finally { await client.close(); }
});
