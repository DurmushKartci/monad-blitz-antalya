'use client';
import { useLive } from '@/lib/live';
import Link from 'next/link';
import { useMemo, useState, type ReactNode } from 'react';
import type { Market, UserResponse } from '@gunes-payi/shared';
import { Banner } from '@/components/Banner';
import { Badge, LiveDot } from '@/components/Badge';
import { Button, buttonClass } from '@/components/Button';
import { Card } from '@/components/Card';
import { Icon } from '@/components/Icon';
import { Segment } from '@/components/Segment';
import { Skeleton } from '@/components/Skeleton';
import { TxRow } from '@/components/TxRow';
import { formatKwh2, formatMon4, formatPrice, kwhNum, formatTime, tlHint } from '@/lib/format';
import { Cuzdan } from '@/components/hesap/Cuzdan';
import { SlotChart } from '@/components/hesap/SlotChart';
import { buyModeLabel } from '@/components/hesap/AlimKurali';
import { sellRuleSummary } from '@/components/hesap/SatisKurali';
import { dayLabel, slotSeries } from '@/components/hesap/util';
import { useHesap } from '@/components/hesap/HesapContext';

export type Role = 'new' | 'producer' | 'consumer' | 'both';
export const roleOf = (d: UserResponse): Role => (d.panels.length && d.connections.length ? 'both' : d.panels.length ? 'producer' : d.connections.length ? 'consumer' : 'new');

/** Yükleme / hata kapısı: alt sayfalar yalnız hazır veriyle çizilir. */
export function HesapKapi({ children, title }: { title: string; children: (c: ReturnType<typeof useHesap> & { data: UserResponse }) => ReactNode }) {
  const c = useHesap();
  if (c.loading && !c.data) {
    return (
      <div aria-busy="true" style={{ display: 'grid', gap: 'var(--s-4)' }}>
        <Skeleton variant="title" style={{ width: 220 }} />
        <div className="kpi-grid">{[0, 1, 2, 3].map((i) => <Skeleton key={i} style={{ height: 96, width: '100%' }} />)}</div>
        <Skeleton style={{ width: '100%', height: 200 }} />
      </div>
    );
  }
  if (c.error || !c.data || !c.user) {
    return (
      <>
        <h1 className="h1">{title}</h1>
        <Banner tone="hata" title="Hesabın yüklenemedi">{c.error ?? 'Giriş yapmalısın.'}</Banner>
        <div><Button onClick={() => void c.reload()}>Tekrar dene</Button></div>
      </>
    );
  }
  return <>{children({ ...c, data: c.data })}</>;
}

export function useSummary(d: UserResponse) {
  return useMemo(() => {
    const prod = slotSeries(d.readings, 'production', d.panels.map((p) => p.id));
    const cons = slotSeries(d.readings, 'consumption', d.connections.map((c) => c.id));
    return {
      prod, cons,
      income: d.poolShares.reduce((a, p) => a + p.claimableIncome.mon, 0),
      walletWh: d.balances.reduce((a, b) => a + b.wh, 0),
      budget: d.connections.reduce((a, c) => a + c.rule.deposit.mon, 0),
    };
  }, [d]);
}
const mon2 = (n: number) => n.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 4 });

export function SayfaBasi({ label, title, children }: { label: string; title: string; children?: ReactNode }) {
  return (
    <div className="page-head">
      <div><span className="label-mono">{label}</span><h1 className="h1">{title}</h1></div>
      {children && <div className="row">{children}</div>}
    </div>
  );
}

/* --------------------------------- Genel bakış -------------------------------- */
export function GenelBakis() {
  return <HesapKapi title="Genel bakış">{(c) => <Genel {...c} />}</HesapKapi>;
}

function Genel({ user, data, setData, marketName, markets }: ReturnType<typeof useHesap> & { data: UserResponse }) {
  const { online } = useLive();
  const role = roleOf(data);
  const m = useSummary(data);
  const [seri, setSeri] = useState<'uretim' | 'tuketim'>(role === 'consumer' ? 'tuketim' : 'uretim');
  const patch = (fn: (d: UserResponse) => UserResponse) => setData((d) => (d ? fn(d) : d));
  const first = user!.name.split(' ')[0];
  const day = new Intl.DateTimeFormat('tr-TR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Europe/Istanbul' }).format(new Date());
  const mk: Market | undefined = markets.find((x) => x.id === (data.panels[0]?.marketId ?? data.connections[0]?.marketId ?? data.balances[0]?.marketId));
  const activeSeries = seri === 'uretim' ? m.prod : m.cons;
  const prodTxt = m.prod.day ? kwhNum(m.prod.totalWh) : '–';
  const consTxt = m.cons.day ? kwhNum(m.cons.totalWh) : '–';
  const gunluk = role === 'consumer' ? ['Bugün tüketilen', consTxt] : role === 'both' ? ['Üretim / tüketim', m.prod.day || m.cons.day ? `${prodTxt} / ${consTxt}` : '–'] : ['Bugün üretilen', prodTxt];
  const rules = [
    ...data.panels.map((p) => ({ id: p.id, name: `${p.name} · otomatik sat`, sub: sellRuleSummary(p.rule), href: `/panel/${p.id}` })),
    ...data.connections.map((c) => ({ id: c.id, name: `${c.name} · ${buyModeLabel(c.rule.mode).toLocaleLowerCase('tr-TR')}`, sub: `Tavan ${formatPrice(c.rule.maxPrice)} · günlük ${formatMon4(c.rule.dailyBudget)}`, href: `/baglanti/${c.id}` })),
  ];
  return (
    <>
      <div className="page-head">
        <div><span className="label-mono">{day}{mk ? ` · ${mk.name}` : ''}</span><h1 className="h1">Merhaba {first}</h1></div>
        <div className="row">
          {role !== 'new' && role !== 'consumer' && <Link className={buttonClass({ variant: 'ghost' })} href="/panel/yeni">Panel ekle</Link>}
          {role !== 'new' && role !== 'producer' && <Link className={buttonClass({ variant: 'ghost' })} href="/baglanti/yeni">Bağlantı ekle</Link>}
          {mk && <Link className={buttonClass({})} href={`/pazar/${mk.id}`}><Icon name="store" />Pazarı aç</Link>}
        </div>
      </div>

      <section aria-label="Özet" className="kpi-grid">
        <article className="card card--data kpi"><div className="kpi__top"><span className="label-mono">Bakiye</span><Icon name="bolt" /></div><div className="balance">{kwhNum(m.walletWh)}<span className="unit">kWh</span></div><span className="small">{data.balances.length ? `${data.balances.length} pazarda cüzdanında` : 'Henüz enerji yok'}</span></article>
        <article className="card kpi"><div className="kpi__top"><span className="label-mono">{gunluk[0]}</span><span className="badge badge--uretim">{m.prod.isToday || m.cons.isToday ? 'Bugün' : 'Son okuma'}</span></div><div className="kpi__value">{gunluk[1]}{gunluk[1] !== '–' && <span className="unit">kWh</span>}</div><span className="small muted">{role === 'both' && (m.prod.day || m.cons.day) ? 'Net: ' + ((m.prod.totalWh - m.cons.totalWh) / 1000).toLocaleString('tr-TR', { maximumFractionDigits: 2 }) + ' kWh' : m.prod.day || m.cons.day ? 'Sayaç okumalarından' : 'Henüz okuma yok'}</span></article>
        <article className="card kpi"><div className="kpi__top"><span className="label-mono">Çekilebilir gelir</span><Icon name="wallet" /></div><div className="kpi__value">{mon2(m.income)}<span className="unit">MON</span></div><span className="small muted">≈ ₺{(m.income * 2.5).toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} · temsili</span></article>
        <article className="card kpi"><div className="kpi__top"><span className="label-mono">Yeşil sertifika</span><span className="badge badge--sertifika">{data.certificates.length ? 'Yakıldı' : 'Yok'}</span></div><div className="kpi__value">{data.certificates.length}<span className="unit">adet</span></div><span className="small muted">{data.certificates.length ? 'Zincirde doğrulanabilir' : 'Henüz kWh yakmadın'}</span></article>
      </section>

      <section className="card card--soft" aria-label="Zincir kaydı bekleyen enerji">
        <div className="fee-line"><span>Bekleyen üretim</span><b>{kwhNum(data.pendingProductionWh ?? 0)} kWh</b></div>
        <div className="fee-line"><span>Bekleyen tüketim</span><b>{kwhNum(data.pendingConsumptionWh ?? 0)} kWh</b></div>
        <p className="small muted">Demo okumalarıdır; sonraki toplu kayıtla zincire yazılır.</p>
      </section>
      {role === 'new' && <Yeni />}

      <div className="dash-grid">
        <div className="dash-col">
          {role !== 'new' && (
            <section className="card" aria-labelledby="gunluk">
              <div className="card__head card__head--stack">
                <div><h2 className="h3" id="gunluk">{seri === 'uretim' ? 'Üretim' : 'Tüketim'} · 15 dakikalık dilimler</h2><p className="small muted">kWh · İstanbul saati{activeSeries.day && !activeSeries.isToday ? ` · son okuma günü ${dayLabel(activeSeries.day)}` : ''}</p></div>
                {role === 'both' ? <Segment label="Seri" value={seri} onChange={setSeri} options={[{ value: 'uretim', label: 'Üretim' }, { value: 'tuketim', label: 'Tüketim' }]} /> : <LiveDot online={online} />}
              </div>
              {activeSeries.day
                ? <SlotChart series={activeSeries} title={seri === 'uretim' ? 'Üretim' : 'Tüketim'} soft={seri === 'tuketim'} />
                : <div className="chart-empty"><Icon name={seri === 'uretim' ? 'sun' : 'plug'} /><p className="body-strong">Bugün henüz {seri === 'uretim' ? 'üretim' : 'tüketim'} okuması yok</p><p className="small muted">Sayaç ilk okumayı gönderince grafik burada çizilir.</p></div>}
            </section>
          )}
          <div className="pair">
            <section className="card" aria-labelledby="pn-o">
              <div className="card__head"><h2 className="h3" id="pn-o">Panellerim</h2><Link className="link" href="/hesabim/paneller">Tümünü gör</Link></div>
              {data.panels.length ? (
                <ul className="mini-list">{data.panels.slice(0, 3).map((p) => (
                  <li key={p.id}><span className="icon-tile icon-tile--gunes"><Icon name="panel" /></span>
                    <div className="mini-list__main"><Link className="body-strong" href={`/panel/${p.id}`}>{p.name}</Link><span className="small muted">{p.capacityKwp.toLocaleString('tr-TR')} kWp · {marketName(p.marketId)}</span></div>
                    <Badge tone={p.approved ? 'basari' : 'uyari'}>{p.approved ? 'Onaylı' : 'Bekliyor'}</Badge></li>))}</ul>
              ) : <p className="small muted">Henüz panelin yok. <Link className="link" href="/panel/yeni">Panel ekle</Link></p>}
            </section>
            <section className="card" aria-labelledby="bg-o">
              <div className="card__head"><h2 className="h3" id="bg-o">Bağlantı noktalarım</h2><Link className="link" href="/hesabim/baglantilar">Tümünü gör</Link></div>
              {data.connections.length ? (
                <ul className="mini-list">{data.connections.slice(0, 3).map((c) => (
                  <li key={c.id}><span className="icon-tile icon-tile--gece"><Icon name={c.kind === 'home' ? 'home' : c.kind === 'shop' ? 'building' : 'factory'} /></span>
                    <div className="mini-list__main"><Link className="body-strong" href={`/baglanti/${c.id}`}>{c.name}</Link><span className="small muted">{buyModeLabel(c.rule.mode)} · {marketName(c.marketId)}</span></div>
                    <Badge tone={c.approved ? 'basari' : 'uyari'}>{c.approved ? 'Onaylı' : 'Bekliyor'}</Badge></li>))}</ul>
              ) : <p className="small muted">Henüz bağlantı noktan yok. <Link className="link" href="/baglanti/yeni">Bağlantı ekle</Link></p>}
            </section>
          </div>
          <section className="card" id="otomasyon" aria-labelledby="oto-b">
            <div className="card__head"><h2 className="h3" id="oto-b">Otomasyon kuralları</h2><div className="row"><Badge tone="bilgi">{rules.length} kural</Badge><Link className="link" href="/hesabim/otomasyon">Tümünü gör</Link></div></div>
            {rules.length ? (
              <ul className="rule-list rule-list--kompakt">{rules.slice(0, 2).map((r) => (
                <li key={r.id}><Link href={r.href} style={{ textDecoration: 'none', color: 'inherit' }}><span className="body-strong">{r.name}</span><span className="small muted">{r.sub}</span></Link></li>))}</ul>
            ) : <p className="small muted">Kural, panel ya da bağlantı eklediğinde oluşur.</p>}
          </section>
        </div>

        <div className="dash-col">
          <Cuzdan data={data} marketName={marketName} patch={patch} showIncome={role !== 'consumer'} showWallet />
          <section className="card" aria-labelledby="islemler">
            <div className="card__head"><div><h2 className="h3" id="islemler">Son işlemler</h2></div><Link className="link" href="/hesabim/pazar">Tümünü gör</Link></div>
            {data.recentTrades.length ? (
              <ul className="feed">{data.recentTrades.slice(0, 4).map((t) => (
                <TxRow key={t.id} icon="down" tile="yaprak" title={`Alım · ${kwhNum(t.wh)} kWh`} time={`${formatTime(t.at)} · ${marketName(t.marketId)}${t.isAuto ? ' · otomatik' : ''}`} amount={formatMon4(t.total)} hash={t.tx.hash} explorerUrl={t.tx.explorerUrl} />))}</ul>
            ) : <p className="small muted">Henüz işlemin yok. Bir pazardan enerji aldığında ya da otomatik alım çalıştığında burada görünür.</p>}
          </section>
          <section id="sertifikalar" className="card cert" aria-labelledby="sert-b">
            <div>
              <span className="badge badge--sertifika">Yeşil sertifika</span>
              <h2 className="h3 cert-title" id="sert-b">{data.certificates.length ? `${data.certificates.length} sertifikan var` : 'Henüz sertifikan yok'}</h2>
              <p className="small">{data.certificates.length ? `Son: ${data.certificates[0].no} · ${formatKwh2(data.certificates[0].wh)}` : `${kwhNum(m.walletWh)} kWh bakiyeni yaktığında zincirde bir kez kullanılan sertifika alırsın.`}</p>
              <Link className="link cert-link" href="/hesabim/sertifikalar">Sertifikalarıma git</Link>
            </div>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className="cert__mascot" src="/assets/maskot/gunes-yaprak.svg" alt="" width={96} height={96} />
          </section>
        </div>
      </div>
    </>
  );
}

/* ------------------------------ yeni kullanıcı ----------------------------- */
function Yeni() {
  return (
    <>
      <section className="card card--soft" aria-labelledby="hos-b" style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: 'var(--s-4)', alignItems: 'center' }}>
        <div>
          <h2 className="h2" id="hos-b">Cüzdanın hazır, ilk adımını seç</h2>
          <p className="muted">Panel eklersen üretici, bağlantı noktası eklersen tüketici olursun; ikisini de ekleyebilirsin.</p>
        </div>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/assets/maskot/gunes.svg" alt="" width={72} height={72} />
      </section>
      <div className="grid grid--2">
        <Link href="/panel/yeni" className="card" style={{ textDecoration: 'none', color: 'inherit', display: 'grid', gap: 'var(--s-2)' }}>
          <span className="icon-tile icon-tile--gunes"><Icon name="panel" /></span>
          <span className="h3">Güneş panelim var</span><span className="small muted">Panel ekle, üretimini komşularına sat.</span><span className="link">Panel ekle</span>
        </Link>
        <Link href="/baglanti/yeni" className="card" style={{ textDecoration: 'none', color: 'inherit', display: 'grid', gap: 'var(--s-2)' }}>
          <span className="icon-tile icon-tile--gece"><Icon name="plug" /></span>
          <span className="h3">Elektrik kullanıyorum</span><span className="small muted">Bağlantı noktası ekle, güneş enerjisini otomatik al.</span><span className="link">Bağlantı noktası ekle</span>
        </Link>
      </div>
    </>
  );
}
export { tlHint };
