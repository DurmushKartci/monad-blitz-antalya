import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import { z } from 'zod';
import type { Market, PoolSnapshot, Panel, Connection } from '../../packages/shared/src/types.ts';
import { formatKwh, formatMon } from '../../packages/shared/src/price.ts';
import { ApiClient, ApiFailure } from './client.ts';

const no = z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_-]*$/, 'Geçerli pazar/varlık numarası veya kimliği girin.').max(100);
const number = new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 4 });
const price = (value: number) => `${number.format(value)} MON/kWh`;
const date = (at: string) => `${at} (UTC)`;
const marketView = (m: Market) => ({
  no: m.id, ad: m.name, tur: m.kind, zincirFiyati: m.chainPrice ?? m.currentPrice,
  ongorulenFiyat: m.projectedPrice ?? null, havuzKwh: m.supplyWh / 1000,
  ongorulenHavuzKwh: m.projectedSupplyWh === undefined ? null : m.projectedSupplyWh / 1000
});
const marketText = (m: Market) => `${m.name} (${m.id}, ${m.kind}): zincir ${price((m.chainPrice ?? m.currentPrice).mon)}, öngörü ${m.projectedPrice ? price(m.projectedPrice.mon) : 'henüz yok'}, havuz ${formatKwh(m.supplyWh)}.`;
function result(text: string, data: Record<string, unknown>): CallToolResult {
  return { content: [{ type: 'text', text }], structuredContent: data };
}
function extremes(points: PoolSnapshot[]) {
  if (!points.length) return null;
  return { enDusuk: points.reduce((a, b) => a.price.mon <= b.price.mon ? a : b), enYuksek: points.reduce((a, b) => a.price.mon >= b.price.mon ? a : b) };
}
function ruleText(asset: Panel | Connection) {
  const r = asset.rule;
  if ('sellPercent' in r) return `${asset.name} paneli (${asset.id}): ${r.mode === 'auto' ? `otomatik satış açık; üretimin %${r.sellPercent} kadarı, en az ${price(r.minPrice.mon)} fiyatla satışa sunulur` : 'elle satış; otomatik satış kapalı'}.`;
  const mode = { consumption: 'tüketim açığını karşılar', daily_target: `günde ${formatKwh(r.dailyTargetWh)} hedefler`, off: 'otomatik alım kapalı' }[r.mode];
  return `${asset.name} bağlantısı (${asset.id}): ${mode}; tavan ${price(r.maxPrice.mon)}, günlük bütçe ${formatMon(r.dailyBudget)}, ortak otomasyon bakiyesi ${formatMon(r.deposit)}.`;
}
const guarantee = 'Otomatik işlem sınırları kontratta denetlenir; sunucu bile bu sınırları aşamaz. Bu garanti otomasyon içindir; elle işlemler ayrı kullanıcı talimatlarıdır. Testnet kullanılır.';
const historyNote = 'API geçmişi gerçek UTC kayıt zamanını taşır; demo saatiyle eşleştirme ve gelecekteki fiyat eğrisi sunmaz. Bu yüzden son 24 demo saati veya bugünün en ucuz demo saati güvenilir biçimde belirlenemiyor.';

export function createServer(api: ApiClient) {
  const server = new McpServer({ name: 'gunes-payi', version: '0.1.0' });
  function register(name: string, description: string, inputSchema: z.ZodRawShape, run: (input: Record<string, string>) => Promise<CallToolResult>) {
    server.registerTool(name, { description, inputSchema, annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true } }, async input => {
      try { return await run(input as Record<string, string>); }
      catch (error) { return { ...result(error instanceof ApiFailure ? error.message : 'API yanıtı işlenemedi; sunucunun veri sözleşmesini kontrol edin.', { hata: true }), isError: true }; }
    });
  }
  register('pazarlari_listele', 'Demo pazarlarını, türlerini, zincir/öngörü fiyatlarını ve havuz arzını kWh olarak listeler.', {}, async () => {
    const { markets } = await api.markets();
    return result(markets.length ? markets.map(marketText).join('\n') : 'Henüz demo pazarı yok.', { pazarlar: markets.map(marketView) });
  });
  register('pazar_ozeti', 'Pazarın fiyatı, arzı, fiyat geçmişi ve gezgin bağlantılı son işlemler. Demo geçmişi eksikse açıkça bildirir.', { pazar_no: no }, async ({ pazar_no }) => {
    const [{ market, recentTrades }, history] = await Promise.all([api.market(pazar_no), api.history(pazar_no)]);
    const ext = extremes(history.points.filter(p => !p.projected));
    const text = ext ? `API'nin son 24 gerçek saatlik zincir geçmişi: en düşük ${price(ext.enDusuk.price.mon)} (${date(ext.enDusuk.at)}), en yüksek ${price(ext.enYuksek.price.mon)} (${date(ext.enYuksek.at)}).` : 'Zincir fiyat geçmişi henüz yok.';
    const trades = recentTrades.slice(0, 10);
    return result([marketText(market), text, historyNote, trades.length ? trades.map(t => `${formatKwh(t.wh)} · ${price(t.unitPrice.mon)} · ${date(t.at)} · ${t.tx.explorerUrl || 'Gezgin bağlantısı yok'}`).join('\n') : 'Son işlem yok.'].join('\n'), {
      pazar: marketView(market), son24GercekSaat: ext, son24DemoSaat: null, gecmisNotu: historyNote, sonIslemler: trades
    });
  });
  register('demo_saati', 'Global demo zamanı, gün indeksi, çalışma durumu ve sonraki zincir kaydına kalan gerçek saniye.', {}, async () => {
    const c = await api.clock();
    return result(`Demo zamanı ${date(c.demoTime)}; gün indeksi ${c.dayIndex} (0'dan başlar). ${c.running ? `Çalışıyor; sonraki zincir kaydı ${number.format(c.nextSettlementInSec)} gerçek saniye sonra.` : 'Duraklatılmış; yeni otomatik zincir kaydı beklenmiyor.'}`, { ...c });
  });
  register('hesabim', 'Giriş gerekir: kendi panelleriniz, bağlantılarınız, pazar bakiyeleri, bekleyen ölçümler, gelir ve kurallar.', {}, async () => {
    const a = await api.account();
    return result([
      `${a.user.name}: ${a.panels.length} panel, ${a.connections.length} bağlantı.`,
      ...a.panels.map(ruleText), ...a.connections.map(ruleText),
      ...a.balances.map(b => `Pazar ${b.marketId} bakiyesi: ${formatKwh(b.wh)}.`),
      `Bekleyen üretim: ${a.pendingProductionWh === undefined ? 'API bildirmedi' : formatKwh(a.pendingProductionWh)}; tüketim: ${a.pendingConsumptionWh === undefined ? 'API bildirmedi' : formatKwh(a.pendingConsumptionWh)}.`,
      ...a.poolShares.map(s => `Pazar ${s.marketId} çekilebilir gelir: ${formatMon(s.claimableIncome)}.`)
    ].join('\n'), { kullanici: { id: a.user.id, ad: a.user.name }, paneller: a.panels, baglantilar: a.connections, bakiyeler: a.balances.map(b => ({ pazarNo: b.marketId, kwh: b.wh / 1000 })), bekleyenUretimKwh: a.pendingProductionWh === undefined ? null : a.pendingProductionWh / 1000, bekleyenTuketimKwh: a.pendingConsumptionWh === undefined ? null : a.pendingConsumptionWh / 1000, havuzPaylari: a.poolShares });
  });
  register('sertifika_dogrula', 'Sertifika numarasını API üzerinden doğrular; köken pazarı, kWh ve yakma işleminin gezgin bağlantısını verir.', { no }, async ({ no }) => {
    try {
      const { certificate: c } = await api.certificate(no);
      return result(`Sertifika ${c.no} API kaydında mevcut: köken pazar ${c.marketId}, ${formatKwh(c.wh)}. Yakma işlemi: ${c.tx.explorerUrl || 'bağlantı yok'}. Bu sorgu API kaydını doğrular; bağımsız zincir denetimi yapmaz.`, { bulundu: true, sertifika: c, dogrulama: 'API kaydı' });
    } catch (error) {
      if (error instanceof ApiFailure && error.status === 404) return result(`Sertifika ${no} bulunamadı.`, { bulundu: false, no });
      throw error;
    }
  });
  register('kurallari_acikla', 'Giriş gerekir: kendi panel veya bağlantınızın kontratta tutulan otomatik satış/alım sınırlarını açıklar.', { tur: z.enum(['panel', 'baglanti']), no }, async ({ tur, no }) => {
    const a = await api.account();
    const asset = (tur === 'panel' ? a.panels : a.connections).find(x => x.id === no);
    if (!asset) throw new ApiFailure(404, 'Bu hesapta belirtilen panel veya bağlantı bulunamadı.');
    return result(`${ruleText(asset)}\n${guarantee}`, { tur, no, kural: asset.rule, garanti: guarantee });
  });
  register('ne_zaman_alayim', 'Pazarın kaydedilmiş öngörü fiyatlarını inceler; demo saati eğrisi yoksa kesin saat önermez. Yatırım tavsiyesi değildir, testnet içindir.', { pazar_no: no }, async ({ pazar_no }) => {
    const [history, clock] = await Promise.all([api.history(pazar_no), api.clock()]);
    const observed = extremes(history.points.filter(p => p.projected));
    return result(`${historyNote}\n${observed ? `Mevcut öngörü örneklerinde en düşük fiyat ${price(observed.enDusuk.price.mon)}, gerçek kayıt zamanı ${date(observed.enDusuk.at)}. Bu, bugünün en ucuz demo saati veya gelecek fiyat tahmini değildir.` : 'Kaydedilmiş öngörü fiyatı da henüz yok.'}\nYatırım tavsiyesi değildir; yalnız Monad testnet demosudur.`, { pazarNo: pazar_no, demoZamani: clock.demoTime, onerilenDemoSaati: null, gozlenenEnDusukOngoru: observed?.enDusuk ?? null, sinir: historyNote, testnet: true });
  });
  return server;
}
