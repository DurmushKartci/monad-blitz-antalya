'use client';
import { useLive } from '@/lib/live';
import { marketSnapshot, buyCeiling } from '@/lib/market-state';
import Link from 'next/link';
import { useCallback, useEffect, useId, useMemo, useState } from 'react';
import type { MarketResponse, PoolSnapshot, ServerEvent, TxRef, UserResponse } from '@gunes-payi/shared';
import { api, errorMessage, ApiException } from '@/lib/api';
import { subscribeEvents } from '@/lib/events';
import { BUY_MODE_LABEL, CONNECTION_LABEL, KIND_ICON, KIND_LABEL, formatMon4, formatTime, kwhNum, monNum, parseKwhToWh, priceNum, tlHint } from '@/lib/format';
import { useSession } from '@/lib/session';
import { Badge, LiveDot } from '@/components/Badge';
import { Banner } from '@/components/Banner';
import { buttonClass, Button } from '@/components/Button';
import { Card, CardHead } from '@/components/Card';
import { EmptyState } from '@/components/EmptyState';
import { Input, Select } from '@/components/Field';
import { Icon } from '@/components/Icon';
import { Modal, Sum } from '@/components/Modal';
import { PriceChart } from '@/components/PriceChart';
import { Skeleton } from '@/components/Skeleton';
import { TabPanel, Tabs } from '@/components/Tabs';
import { useToast } from '@/components/Toast';
import { TxRow, type TxRowProps } from '@/components/TxRow';

type FeedItem = TxRowProps & { key: string };

const toWei = (mon: number) => (BigInt(Math.round(mon * 1e9)) * 10n ** 9n).toString();

function sharePercent(shares: string, total: string): number {
  try { const t = BigInt(total); return t === 0n ? 0 : Number((BigInt(shares) * 10000n) / t) / 100; } catch { return 0; }
}

/** /pazar/[id]: herkese açık vitrin (GPZ-Q15). Anlık fiyat, 24 s grafik, Hemen al, canlı akış, havuz payım. */
export function PazarSayfasi({ id }: { id: string }) {
  const { user, ready } = useSession();
  const toast = useToast();
  const { clock, stopped } = useLive();
  const [data, setData] = useState<MarketResponse | null>(null);
  const [points, setPoints] = useState<PoolSnapshot[]>([]);
  const [snap, setSnap] = useState<{ supplyWh: number; price: number } | null>(null);
  const [prevPrice, setPrevPrice] = useState<number | null>(null);
  const [error, setError] = useState<{ notFound: boolean; message: string } | null>(null);
  const [account, setAccount] = useState<UserResponse | null>(null);
  const [events, setEvents] = useState<ServerEvent[]>([]);
  const [fresh, setFresh] = useState<string | null>(null);
  const [online, setOnline] = useState(false);
  const [tab, setTab] = useState('paneller');
  const tabBase = useId();

  // buy
  const [kwhText, setKwhText] = useState('1');
  const [slip, setSlip] = useState('2');
  const [buyOpen, setBuyOpen] = useState(false);
  const [buying, setBuying] = useState(false);
  // sell
  const [sellOpen, setSellOpen] = useState(false);
  const [sellText, setSellText] = useState('');
  const [selling, setSelling] = useState(false);
  const [claiming, setClaiming] = useState(false);

  const load = useCallback(async () => {
    try {
      const [m, h] = await Promise.all([api.market(id), api.priceHistory(id)]);
      setData(m);
      setPoints(h.points.length ? h.points : m.priceHistory);
      setSnap(marketSnapshot(m.market));
      setEvents((prev) => (prev.length ? prev : m.recentTrades.map((t): ServerEvent => ({ id: `t-${t.id}`, type: 'trade', at: t.at, marketId: m.market.id, data: t }))));
      setError(null);
    } catch (e) {
      setError({ notFound: e instanceof ApiException && e.status === 404, message: errorMessage(e) });
    }
  }, [id]);
  const loadAccount = useCallback(async () => {
    if (!user) { setAccount(null); return; }
    try { setAccount(await api.user(user.id)); } catch { setAccount(null); }
  }, [user]);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => { if (ready) void loadAccount(); }, [ready, loadAccount]);

  useEffect(() => subscribeEvents({
    marketId: id,
    onStatus: (s) => setOnline(s === 'live'),
    onEvent: (e) => {
      if (e.type === 'tick') {
        const tick = e.data.markets.find(m => m.id === id);
        if (!tick) return;
        setSnap(s => { if (s) setPrevPrice(s.price); return { supplyWh: tick.projectedSupplyWh, price: tick.projectedPrice.mon }; });
        setData(d => d ? { ...d, market: { ...d.market, chainPrice: tick.chainPrice, currentPrice: tick.chainPrice, supplyWh: tick.chainSupplyWh, projectedPrice: tick.projectedPrice, projectedSupplyWh: tick.projectedSupplyWh } } : d);
        return;
      }
      if (e.type === 'demoStopped' || e.marketId !== id) return;
      if (e.type === 'priceChanged') {
        setSnap((s) => { if (s) setPrevPrice(s.price); return { supplyWh: e.data.supplyWh, price: e.data.price.mon }; });
        setData(d => d ? { ...d, market: { ...d.market, chainPrice: e.data.price, currentPrice: e.data.price, supplyWh: e.data.supplyWh } } : d);
        setPoints((p) => [...p.slice(-95), e.data]);
        return;
      }
      setEvents((l) => [e, ...l.filter((x) => x.id !== e.id)].slice(0, 20));
      setFresh(e.id);
      void loadAccount();
    },
  }), [id, loadAccount]);

  const panelName = useCallback((pid: string) => data?.panels.find((p) => p.id === pid)?.name ?? 'Bir panel', [data]);
  const connName = useCallback((cid: string) => data?.connections.find((c) => c.id === cid)?.name ?? 'Bir bağlantı noktası', [data]);

  const feed: FeedItem[] = useMemo(() => events.map((e): FeedItem | null => {
    const base = { key: e.id, time: formatTime(e.at), hash: undefined as string | undefined, isNew: e.id === fresh };
    const withTx = (tx: TxRef) => ({ hash: tx.hash, explorerUrl: tx.explorerUrl });
    switch (e.type) {
      case 'production': return { ...base, ...withTx(e.data.tx), icon: 'sun', title: `${panelName(e.data.sourceId)} üretim bastı`, amount: `+${kwhNum(e.data.wh)} kWh`, incoming: true };
      case 'consumption': return { ...base, ...withTx(e.data.tx), icon: 'plug', title: `${connName(e.data.sourceId)} tüketim kaydetti`, amount: `${kwhNum(e.data.wh)} kWh` };
      case 'poolDeposit': return { ...base, ...withTx(e.data.tx), icon: 'down', tile: 'yaprak', title: `Havuza ${kwhNum(e.data.wh)} kWh girdi`, amount: `+${kwhNum(e.data.wh)} kWh`, incoming: true };
      case 'trade': return { ...base, ...withTx(e.data.tx), icon: 'down', tile: 'gunes', title: `${e.data.buyer.name}, ${kwhNum(e.data.wh)} kWh aldı${e.data.isAuto ? ' (otomatik)' : ''}`, time: `${formatTime(e.at)}`, amount: formatMon4(e.data.total) };
      case 'certificate': return { ...base, ...withTx(e.data.tx), icon: 'leaf', tile: 'yaprak', title: `${e.data.owner.name}, ${kwhNum(e.data.wh)} kWh yaktı`, amount: e.data.no };
      case 'claim': return { ...base, ...withTx(e.data.tx), icon: 'wallet', tile: 'gece', title: 'Havuz geliri çekildi', amount: formatMon4(e.data.amount), incoming: true };
      default: return null;
    }
  }).filter((x): x is FeedItem => x !== null), [events, fresh, panelName, connName]);

  if (error) {
    return (
      <div className="page-wrap">
        <Card><EmptyState title={error.notFound ? 'Böyle bir pazar yok' : 'Pazar yüklenemedi'} action={<Button href="/pazarlar">Pazarlara dön</Button>}>{error.notFound ? 'Adresi kontrol et ya da listeden bir pazar seç.' : error.message}</EmptyState></Card>
      </div>
    );
  }
  if (!data || !snap) {
    return (
      <div className="page-wrap" aria-busy="true">
        <Skeleton variant="title" /><div className="grid grid--3"><Card><Skeleton style={{ height: 90 }} /></Card><Card><Skeleton style={{ height: 90 }} /></Card><Card><Skeleton style={{ height: 90 }} /></Card></div>
        <Card><Skeleton style={{ height: 300 }} /></Card>
      </div>
    );
  }

  const m = data.market;
  const price = snap.price;
  const diff = prevPrice === null ? 0 : price - prevPrice;
  const empty = m.supplyWh <= 0;
  const share = account?.poolShares.find((p) => p.marketId === m.id);
  const walletWh = account?.balances.find((b) => b.marketId === m.id)?.wh ?? 0;

  // Hemen al hesabı
  const wh = parseKwhToWh(kwhText);
  const kwhVal = wh ? wh / 1000 : 0;
  const slipPct = Number(slip);
  const maxUnitPrice = buyCeiling(m.chainPrice ?? m.currentPrice, slipPct, m.cap);
  const maxUnit = maxUnitPrice.mon;
  const tradePrice = (m.chainPrice ?? m.currentPrice).mon;
  let amountError = '';
  if (!wh) amountError = 'Geçerli bir miktar yaz (örn. 1,5).';
  else if (wh > m.supplyWh) amountError = `Havuzda yalnız ${kwhNum(m.supplyWh)} kWh var.`;
  const loginHref = `/giris?next=${encodeURIComponent(`/pazar/${id}`)}`;

  async function confirmBuy() {
    if (!wh || amountError) return;
    setBuying(true);
    const res = await toast.runTx(() => api.buy({ marketId: m.id, wh, maxUnitPrice }), { done: `${kwhNum(wh)} kWh alındı · zincire yazıldı` });
    setBuying(false);
    setBuyOpen(false);
    if (res) { void load(); void loadAccount(); }
  }
  async function confirmSell() {
    const w = parseKwhToWh(sellText);
    if (!w || w > walletWh) return;
    setSelling(true);
    const res = await toast.runTx(() => api.sell({ marketId: m.id, wh: w }), { done: `${kwhNum(w)} kWh havuza satıldı · zincire yazıldı` });
    setSelling(false);
    setSellOpen(false);
    if (res) { void load(); void loadAccount(); }
  }
  async function claim() {
    setClaiming(true);
    const res = await toast.runTx(() => api.claim({ marketId: m.id }), { done: 'Gelir cüzdanına aktarıldı' });
    setClaiming(false);
    if (res) void loadAccount();
  }

  const sellWh = parseKwhToWh(sellText);
  const sellError = sellText && (!sellWh ? 'Geçerli bir miktar yaz.' : sellWh > walletWh ? `Cüzdanında ${kwhNum(walletWh)} kWh var.` : '');
  const last = data.recentTrades[0];
  const chg = points.length > 1 && points[0].price.mon > 0 ? ((points[points.length - 1].price.mon - points[0].price.mon) / points[0].price.mon) * 100 : null;

  return (
    <div className="page-wrap">
      <nav aria-label="Konum"><ol className="breadcrumb"><li><Link href="/pazarlar">Pazarlar</Link></li><li aria-current="page">{m.name}</li></ol></nav>
      <div className="page-head">
        <div className="row pazar-title">
          <span className="icon-tile icon-tile--gunes"><Icon name={KIND_ICON[m.kind]} size="lg" /></span>
          <div>
            <h1 className="h1">{m.name}</h1>
            <div className="row"><Badge>{KIND_LABEL[m.kind]}</Badge><span className="small muted">Yönetici {m.manager.name} · {data.panels.length} panel · {data.connections.length} bağlantı noktası</span><LiveDot online={online} /></div>
          </div>
        </div>
      </div>

      <div className="row row--between" role="status">
        <span className="small">Demo saati: {clock ? formatTime(clock.demoTime) : 'yükleniyor…'}{clock && !clock.running ? ' · duraklatıldı' : ''}</span>
        <span className="small">{stopped ? 'Harcama sınırı: demo durduruldu' : clock?.running ? `Sonraki zincir kaydı: ${Math.ceil(clock.nextSettlementInSec)} sn` : 'Sonraki zincir kaydı: bekleniyor'}</span>
      </div>
      <section className="grid price-hero" aria-label="Anlık fiyat ve arz">
        <Card variant="data" as="article" className="price-big">
          <div className="row row--between"><span className="label-mono">Öngörülen fiyat</span><Badge tone={empty ? 'uyari' : 'uretim'}>{empty ? 'Havuz boş' : 'Havuz açık'}</Badge></div>
          <div className="balance price-big__num" aria-live="polite">{priceNum(price)}<span className="unit">MON/kWh</span></div>
          <div className="small">Zincir fiyatı: {priceNum((m.chainPrice ?? m.currentPrice).mon)} MON/kWh · {tlHint(price)} · temsili
            {Math.abs(diff) > 1e-9 && <> · <span className={`price-delta ${diff > 0 ? 'price-delta--up' : 'price-delta--down'}`}><Icon name={diff > 0 ? 'up' : 'down'} size="sm" />{diff > 0 ? '+' : '−'}{priceNum(Math.abs(diff))}</span></>}
          </div>
        </Card>
        <Card variant="data" as="article" className="price-big">
          <div className="label-mono">Öngörülen havuz arzı</div>
          <div className="balance price-big__num">{kwhNum(snap.supplyWh)}<span className="unit">kWh</span></div>
          <div className="meter" aria-hidden="true"><span style={{ ['--p' as string]: `${Math.min(100, (snap.supplyWh / m.refSupplyWh) * 100)}%` }} /></div>
          <div className="small">Zincirdeki arz {kwhNum(m.supplyWh)} kWh · Referans arz {kwhNum(m.refSupplyWh)} kWh · arz azaldıkça fiyat yükselir</div>
        </Card>
        <Card as="article" className="kpi">
          <div className="label-mono">24 saat değişim</div>
          {chg === null ? (<><div className="kpi__value muted">–</div><span className="small muted">Geçmiş yükleniyor.</span></>)
            : (<><div className="kpi__value">{chg > 0 ? '+' : chg < 0 ? '−' : ''}%{new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 1 }).format(Math.abs(chg))}</div><span className="small muted">{last ? `Son işlem: ${kwhNum(last.wh)} kWh · ${formatTime(last.at)}` : 'Henüz işlem yok.'}</span></>)}
        </Card>
      </section>

      <Banner tone="uyari" title={empty ? 'Şu an satılık enerji yok, fiyat tavanda' : undefined}>{empty ? 'Üretim geldikçe havuz dolar; fiyat arzla birlikte düşer.' : null}</Banner>

      <div className="pazar-grid">
        <Card as="section" aria-labelledby="egri">
          <CardHead id="egri" title="Son 24 saat: fiyat ve arz" hint={`Zincire kaydedilen fiyat ve arz. Taban ${priceNum(m.floor.mon)}, tavan ${priceNum(m.cap.mon)} MON/kWh.`} />
          <PriceChart points={points} />
        </Card>

        <Card as="section" className="buy-card" aria-labelledby="al-b" id="al">
          <h2 className="h3" id="al-b">Hemen al</h2>
          <div className="stack">
            <Input label="Miktar" unit="kWh" inputMode="decimal" value={kwhText} onChange={(e) => setKwhText(e.target.value)} error={kwhText !== '' ? amountError || undefined : 'Miktar yaz.'} />
            <Select label="Kayma sınırı" value={slip} onChange={(e) => setSlip(e.target.value)} hint="Fiyat bu orandan fazla yükselirse işlem iptal olur.">
              <option value="1">%1</option><option value="2">%2</option><option value="5">%5</option>
            </Select>
            <div className="buy-card__total">
              <div className="fee-line"><span>Birim fiyat</span><b>{priceNum(tradePrice)} MON/kWh</b></div>
              <div className="fee-line"><span>Toplam</span><b>{wh && !amountError ? formatMon4(tradePrice * kwhVal) : '–'}</b></div>
              <div className="fee-line"><span>En çok</span><b>{wh && !amountError ? formatMon4(maxUnit * kwhVal) : '–'}</b></div>
            </div>
            {wh && !amountError && <p className="small muted">{tlHint(tradePrice * kwhVal)} · temsili</p>}
            {user || !ready
              ? <Button block disabled={!!amountError || empty || !ready} onClick={() => setBuyOpen(true)}>Hemen al</Button>
              : <Link className={buttonClass({ block: true })} href={loginHref}>Giriş yap ve al</Link>}
            {ready && !user && <p className="small muted">Satın almak için giriş yapmalısın. Hesabın yok mu? <Link className="link" href="/kayit">Kayıt ol</Link></p>}
            <p className="small muted">İşlemi hesabının testnet cüzdanı imzalar. Monad testnet'te yapılır.</p>
          </div>
        </Card>
      </div>

      <div className="pazar-grid pazar-grid--b">
        <Card as="section" aria-labelledby="akis">
          <div className="feed__head"><h2 className="h3" id="akis">Canlı işlem akışı</h2><LiveDot online={online} /></div>
          {feed.length ? <ul className="feed">{feed.map(({ key, ...row }) => <TxRow key={key} {...row} />)}</ul> : <EmptyState title="Henüz işlem yok">İlk üretim ya da alım burada görünür.</EmptyState>}
        </Card>

        <div className="stack">
          {user && share && (
            <Card variant="data" as="section" aria-labelledby="pay-b">
              <div className="card__head"><h2 className="h3" id="pay-b">Havuz payım</h2><span className="label-mono">{user.name}</span></div>
              <div className="balance-card__row">
                <div><span className="label-mono">Payım</span><p className="balance-card__sub">%{new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 2 }).format(sharePercent(share.shares, share.totalShares))}</p></div>
                <div><span className="label-mono">Çekilebilir gelir</span><p className="balance-card__sub">{monNum(share.claimableIncome)}<span className="unit">MON</span></p></div>
              </div>
              <div className="small">Cüzdandaki enerji: <b>{kwhNum(walletWh)} kWh</b> · {tlHint(share.claimableIncome)} gelir</div>
              <div className="stack-actions" style={{ marginTop: 'var(--s-4)' }}>
                <Button size="sm" loading={claiming} disabled={share.claimableIncome.mon <= 0} onClick={claim}>Gelirimi çek</Button>
                <Button size="sm" variant="ghost" disabled={walletWh <= 0} onClick={() => { setSellText(kwhNum(walletWh)); setSellOpen(true); }}>Elden sat</Button>
              </div>
            </Card>
          )}
          {user && !share && account && walletWh > 0 && (
            <Card as="section"><h2 className="h3">Cüzdanındaki enerji</h2><p><b>{kwhNum(walletWh)} kWh</b> bu pazarda duruyor.</p>
              <Button size="sm" variant="ghost" onClick={() => { setSellText(kwhNum(walletWh)); setSellOpen(true); }}>Elden sat</Button></Card>
          )}
          <Card as="section" aria-labelledby="liste">
            <h2 className="h3" id="liste">Paneller ve bağlantı noktaları</h2>
            <Tabs idBase={tabBase} label="Liste türü" value={tab} onChange={setTab} items={[{ id: 'paneller', label: 'Paneller', count: data.panels.length }, { id: 'baglantilar', label: 'Bağlantı noktaları', count: data.connections.length }]} />
            <TabPanel idBase={tabBase} id="paneller" value={tab}>
              {data.panels.length ? (
                <div className="table-wrap"><table className="table"><thead><tr><th scope="col">Panel</th><th scope="col" className="num-cell">Kapasite</th><th scope="col">Satış kuralı</th></tr></thead><tbody>
                  {data.panels.map((p) => (
                    <tr key={p.id}><td>{p.name}</td><td className="num-cell">{p.capacityKwp} kWp</td><td><Badge tone={p.rule.mode === 'auto' ? 'uretim' : 'nötr'}>{p.rule.mode === 'auto' ? `%${p.rule.sellPercent}` : 'Elle'}</Badge></td></tr>
                  ))}</tbody></table></div>
              ) : <p className="small muted">Bu pazarda henüz panel yok.</p>}
            </TabPanel>
            <TabPanel idBase={tabBase} id="baglantilar" value={tab}>
              {data.connections.length ? (
                <div className="table-wrap"><table className="table"><thead><tr><th scope="col">Bağlantı</th><th scope="col">Tür</th><th scope="col">Alım kuralı</th></tr></thead><tbody>
                  {data.connections.map((c) => (
                    <tr key={c.id}><td>{c.name}</td><td>{CONNECTION_LABEL[c.kind]}</td><td><Badge tone={c.rule.mode === 'off' ? 'nötr' : 'bilgi'}>{BUY_MODE_LABEL[c.rule.mode]}</Badge></td></tr>
                  ))}</tbody></table></div>
              ) : <p className="small muted">Bu pazarda henüz bağlantı noktası yok.</p>}
            </TabPanel>
          </Card>
        </div>
      </div>

      <Modal open={buyOpen} onClose={() => !buying && setBuyOpen(false)} title={`${kwhNum(wh ?? 0)} kWh satın alınsın mı?`}
        actions={<><Button variant="ghost" onClick={() => setBuyOpen(false)} disabled={buying}>Vazgeç</Button><Button loading={buying} onClick={confirmBuy} data-autofocus>Onayla ve gönder</Button></>}>
        <p className="muted">{m.name} havuzundan alınır. İşlem zincirde işlenir ve geri alınamaz.</p>
        <Sum rows={[['Miktar', `${kwhNum(wh ?? 0)} kWh`], ['Birim fiyat', `${priceNum(tradePrice)} MON/kWh`], ['Toplam', formatMon4(tradePrice * kwhVal)], ['En çok (kayma %' + slip + ')', formatMon4(maxUnit * kwhVal)]]} />
      </Modal>
      <Modal open={sellOpen} onClose={() => !selling && setSellOpen(false)} title="Elden sat"
        actions={<><Button variant="ghost" onClick={() => setSellOpen(false)} disabled={selling}>Vazgeç</Button><Button loading={selling} disabled={!sellWh || !!sellError} onClick={confirmSell}>Havuza sat</Button></>}>
        <p className="muted">Cüzdanındaki enerjiyi {m.name} havuzuna bırakırsın; gelir payına göre dağılır.</p>
        <div style={{ marginTop: 'var(--s-4)' }}><Input label="Miktar" unit="kWh" inputMode="decimal" value={sellText} onChange={(e) => setSellText(e.target.value)} error={sellError || undefined} hint={`Cüzdanda ${kwhNum(walletWh)} kWh`} /></div>
      </Modal>
    </div>
  );
}
