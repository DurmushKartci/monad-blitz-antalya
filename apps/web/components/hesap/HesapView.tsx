'use client';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import type { UserResponse } from '@gunes-payi/shared';
import { Banner } from '../Banner';
import { Button, buttonClass } from '../Button';
import { Card } from '../Card';
import { EmptyState } from '../EmptyState';
import { Icon } from '../Icon';
import { Skeleton } from '../Skeleton';
import { StatCard } from '../StatCard';
import { TabPanel, Tabs } from '../Tabs';
import { formatKwh2, formatMon4, kwhNum, shortAddr } from '@/lib/format';
import { Cuzdan } from './Cuzdan';
import { BaglantiKarti, IslemListesi, PanelKarti, SertifikaKarti } from './Kartlar';
import { dayLabel, slotSeries } from './util';
import { useAccount } from './useAccount';
import s from './hesap.module.css';

type Role = 'new' | 'producer' | 'consumer' | 'both';
const roleOf = (d: UserResponse): Role => (d.panels.length && d.connections.length ? 'both' : d.panels.length ? 'producer' : d.connections.length ? 'consumer' : 'new');

export function HesapView() {
  const acc = useAccount();
  const { user, data, setData, marketName, error, loading, reload } = acc;
  const [tab, setTab] = useState('paneller');
  const patch = (fn: (d: UserResponse) => UserResponse) => setData((d) => (d ? fn(d) : d));

  if (loading && !data) {
    return (
      <div className="container page-main" aria-busy="true">
        <Skeleton variant="title" style={{ width: 240 }} />
        <div className="kpi-grid">{[0, 1, 2, 3].map((i) => <StatCard key={i} label="" value="" loading />)}</div>
        <Skeleton style={{ width: '100%', height: 180 }} />
      </div>
    );
  }
  if (error || !data || !user) {
    return (
      <div className="container page-main">
        <h1 className="h1">Hesabım</h1>
        <Banner tone="hata" title="Hesabın yüklenemedi">{error ?? 'Giriş yapmalısın.'}</Banner>
        <div><Button onClick={() => void reload()}>Tekrar dene</Button></div>
      </div>
    );
  }

  const role = roleOf(data);
  return (
    <div className="container page-main">
      <div className="page-head">
        <div><span className="label-mono">Hesabım · {shortAddr(user.walletAddress)}</span><h1 className="h1">Merhaba {user.name.split(' ')[0]}</h1></div>
        <nav className={s.actions} aria-label="Hızlı eylemler">
          {role !== 'new' && <Link className={buttonClass({ variant: 'secondary', size: 'sm' })} href="/panel/yeni">Panel ekle</Link>}
          {role !== 'new' && <Link className={buttonClass({ variant: 'secondary', size: 'sm' })} href="/baglanti/yeni">Bağlantı ekle</Link>}
          <Link className={buttonClass({ variant: 'ghost', size: 'sm' })} href="/pazarlar">Pazarlara göz at</Link>
        </nav>
      </div>
      {role === 'new' && <Yeni />}
      {role === 'producer' && <Uretici data={data} marketName={marketName} patch={patch} />}
      {role === 'consumer' && <Tuketici data={data} marketName={marketName} patch={patch} />}
      {role === 'both' && <Ikisi data={data} marketName={marketName} patch={patch} tab={tab} setTab={setTab} />}
    </div>
  );
}

/* ------------------------------ yeni kullanıcı ----------------------------- */
function Yeni() {
  return (
    <div className={s.stack}>
      <Card variant="soft" className={s.welcome} as="section" aria-labelledby="hos-b">
        <div>
          <h2 className="h2" id="hos-b">Cüzdanın hazır, ilk adımını seç</h2>
          <p className="muted">Panel eklersen üretici, bağlantı noktası eklersen tüketici olursun; ikisini de ekleyebilirsin.</p>
        </div>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/assets/maskot/gunes.svg" alt="" width={120} height={120} />
      </Card>
      <div className={s.choices}>
        <Link href="/panel/yeni" className={`card ${s.choice}`}>
          <span className="icon-tile icon-tile--gunes"><Icon name="panel" /></span>
          <span className="h3">Güneş panelim var</span><span className="small muted">Panel ekle, üretimini komşularına sat.</span>
          <span className="link">Panel ekle</span>
        </Link>
        <Link href="/baglanti/yeni" className={`card ${s.choice}`}>
          <span className="icon-tile icon-tile--gece"><Icon name="plug" /></span>
          <span className="h3">Elektrik kullanıyorum</span><span className="small muted">Bağlantı noktası ekle, güneş enerjisini otomatik al.</span>
          <span className="link">Bağlantı noktası ekle</span>
        </Link>
      </div>
      <div><Button href="/pazarlar" variant="ghost" iconAfter="arrow">Pazarlara göz at</Button></div>
    </div>
  );
}

/* --------------------------------- özetler -------------------------------- */
function useSummary(d: UserResponse) {
  return useMemo(() => {
    const prod = slotSeries(d.readings, 'production', d.panels.map((p) => p.id));
    const cons = slotSeries(d.readings, 'consumption', d.connections.map((c) => c.id));
    // Havuza giden: satış kuralına göre tahmin (sunucu bu değeri henüz vermiyor).
    let poolWh = 0;
    if (prod.day) {
      for (const r of d.readings) {
        const p = d.panels.find((x) => x.id === r.sourceId);
        if (r.kind === 'production' && p && p.rule.mode === 'auto' && slotSeries([r], 'production').day === prod.day) poolWh += (r.wh * p.rule.sellPercent) / 100;
      }
    }
    const bought = d.recentTrades.reduce((a, t) => a + t.wh, 0);
    const spent = d.recentTrades.reduce((a, t) => a + t.total.mon, 0);
    return {
      prod, cons, poolWh,
      income: d.poolShares.reduce((a, p) => a + p.claimableIncome.mon, 0),
      walletWh: d.balances.reduce((a, b) => a + b.wh, 0),
      bought, spent,
      budget: d.connections.reduce((a, c) => a + c.rule.deposit.mon, 0),
    };
  }, [d]);
}
const daySub = (sr: { day: string | null; isToday: boolean }) => (sr.day && !sr.isToday ? `Son okuma günü: ${dayLabel(sr.day)}` : sr.day ? 'Bugün' : 'Henüz okuma yok');

function UretimOzet({ d, two }: { d: UserResponse; two?: boolean }) {
  const m = useSummary(d);
  return (
    <section className={two ? s.stack : undefined} aria-label="Üretim özeti">
      {two && <h2 className="h3">Üretim</h2>}
      <div className={two ? 'grid grid--2' : 'kpi-grid'}>
        <StatCard label="Bugün üretilen" value={kwhNum(m.prod.totalWh)} unit="kWh" sub={daySub(m.prod)} empty={!m.prod.day} aside={<Icon name="sun" />} />
        <StatCard label="Havuza giden" value={kwhNum(m.poolWh)} unit="kWh" sub="Satış kuralına göre tahmin" empty={!m.prod.day} aside={<Icon name="swap" />} />
        {!two && <StatCard label="Çekilebilir gelir" value={m.income.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 4 })} unit="MON" sub="Aşağıda pazar başına çekilir" aside={<Icon name="wallet" />} />}
        {!two && <StatCard tone="data" label="Cüzdandaki enerji" value={kwhNum(m.walletWh)} unit="kWh" sub="Elden satabilirsin" aside={<Icon name="bolt" />} />}
      </div>
    </section>
  );
}

function TuketimOzet({ d, two }: { d: UserResponse; two?: boolean }) {
  const m = useSummary(d);
  const one = d.connections.length === 1 ? d.connections[0] : null;
  return (
    <section className={two ? s.stack : undefined} aria-label="Tüketim özeti">
      {two && <h2 className="h3">Tüketim</h2>}
      <div className={two ? 'grid grid--2' : 'kpi-grid'}>
        <StatCard label="Bugün tüketilen" value={kwhNum(m.cons.totalWh)} unit="kWh" sub={daySub(m.cons)} empty={!m.cons.day} aside={<Icon name="plug" />} />
        <StatCard label="Satın alınan" value={kwhNum(m.bought)} unit="kWh" sub="Son işlemlerinden" empty={!d.recentTrades.length} aside={<Icon name="down" />} />
        {!two && <StatCard label="Harcanan" value={m.spent.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 4 })} unit="MON" sub="Son işlemlerinden" empty={!d.recentTrades.length} aside={<Icon name="wallet" />} />}
        {!two && (
          <StatCard tone="data" label="Otomasyon bütçesi" value={m.budget.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 4 })} unit="MON"
            sub={<Link className="link on-dark" href={one ? `/baglanti/${one.id}` : '#baglantilar'}>{one ? 'Bütçe yatır' : 'Bağlantıda bütçe yatır'}</Link>} aside={<Icon name="lock" />} />
        )}
      </div>
    </section>
  );
}

/* -------------------------------- bölümler -------------------------------- */
type Common = { data: UserResponse; marketName: (id: string) => string; patch: (fn: (d: UserResponse) => UserResponse) => void };

function Paneller({ data, marketName }: Common) {
  return (
    <section aria-labelledby="pn-b" className={s.stack}>
      <h2 className="h2" id="pn-b">Panellerim</h2>
      <div className={s.cards}>
        {data.panels.map((p) => <PanelKarti key={p.id} panel={p} marketName={marketName(p.marketId)} />)}
        <Link href="/panel/yeni" className={`card empty add-card ${s.addLink}`}><span className="icon-tile"><Icon name="plus" /></span><span className="h3">Yeni panel ekle</span><span className="small muted">Başka bir çatı ya da pazar için.</span></Link>
      </div>
    </section>
  );
}
function Baglantilar({ data, marketName }: Common) {
  return (
    <section aria-labelledby="bg-b" id="baglantilar" className={s.stack}>
      <h2 className="h2" id="bg-b">Bağlantı noktalarım</h2>
      <div className={s.cards}>
        {data.connections.map((c) => <BaglantiKarti key={c.id} c={c} marketName={marketName(c.marketId)} />)}
        <Link href="/baglanti/yeni" className={`card empty add-card ${s.addLink}`}><span className="icon-tile"><Icon name="plus" /></span><span className="h3">Bağlantı ekle</span><span className="small muted">Ev, dükkân ya da tesis.</span></Link>
      </div>
    </section>
  );
}
function Islemler({ data, marketName }: Common) {
  return (
    <section aria-labelledby="is-b" className={s.stack}>
      <h2 className="h2" id="is-b">İşlemler</h2>
      {data.recentTrades.length ? <Card><IslemListesi trades={data.recentTrades} marketName={marketName} /></Card>
        : <EmptyState title="Henüz işlemin yok">Bir pazardan enerji aldığında ya da otomatik alım çalıştığında burada görünür.</EmptyState>}
    </section>
  );
}
function Sertifikalar({ data, marketName }: Common) {
  return (
    <section aria-labelledby="sr-b" className={s.stack}>
      <h2 className="h2" id="sr-b">Sertifikalarım</h2>
      {data.certificates.length ? <div className={s.cards}>{data.certificates.map((c) => <SertifikaKarti key={c.no} c={c} marketName={marketName(c.marketId)} />)}</div>
        : <EmptyState title="Henüz sertifikan yok" image="/assets/maskot/gunes-yaprak.svg">Cüzdandaki enerjiyi yaktığında zincirde bir kez kullanılan sertifika alırsın.</EmptyState>}
    </section>
  );
}
function Oneri({ title, text, href, label }: { title: string; text: string; href: string; label: string }) {
  return (
    <Card variant="soft" className={s.suggest}>
      <div><h2 className="h3">{title}</h2><p className="small muted">{text}</p></div>
      <Button href={href} variant="secondary" size="sm">{label}</Button>
    </Card>
  );
}

function Uretici(p: Common) {
  return (
    <div className={s.stack}>
      <UretimOzet d={p.data} />
      <Cuzdan data={p.data} marketName={p.marketName} patch={p.patch} showIncome showWallet />
      <Paneller {...p} />
      <Oneri title="Kendi tüketimini de bağla" text="Evini ya da dükkânını ekle; ürettiğin enerjiyi kendin de kullan, sertifikanı al." href="/baglanti/yeni" label="Bağlantı noktası ekle" />
      <Islemler {...p} />
    </div>
  );
}
function Tuketici(p: Common) {
  return (
    <div className={s.stack}>
      <TuketimOzet d={p.data} />
      <Baglantilar {...p} />
      <Cuzdan data={p.data} marketName={p.marketName} patch={p.patch} showIncome={false} showWallet />
      <Sertifikalar {...p} />
      <Oneri title="Panelin varsa ekle, üret ve sat" text="Çatındaki panelin üretimini havuza sat, gelir elde et." href="/panel/yeni" label="Panel ekle" />
      <Islemler {...p} />
    </div>
  );
}
function Ikisi(p: Common & { tab: string; setTab: (t: string) => void }) {
  const m = useSummary(p.data);
  const net = m.prod.totalWh - m.cons.totalWh;
  const base = 'hesap-sekme';
  return (
    <div className={s.stack}>
      <div className={s.two}><UretimOzet d={p.data} two /><TuketimOzet d={p.data} two /></div>
      <Card variant="soft" aria-label="Net denge">
        <div className={s.net}>
          <span className="label-mono">Net denge (üretilen − tüketilen)</span>
          {m.prod.day || m.cons.day
            ? <><span className="balance">{net > 0 ? '+' : ''}{kwhNum(net)}<span className="unit">kWh</span></span>
              <span className="small muted">{net >= 0 ? 'Ürettiğin, tükettiğinden fazla.' : 'Tükettiğin, ürettiğinden fazla.'}</span></>
            : <><span className="balance">–</span><span className="small muted">Veri yok: henüz üretim ya da tüketim okuması gelmedi.</span></>}
        </div>
      </Card>
      <Cuzdan data={p.data} marketName={p.marketName} patch={p.patch} showIncome showWallet />
      <Tabs label="Hesap bölümleri" idBase={base} value={p.tab} onChange={p.setTab} items={[
        { id: 'paneller', label: 'Panellerim', count: p.data.panels.length },
        { id: 'baglantilar', label: 'Bağlantılarım', count: p.data.connections.length },
        { id: 'islemler', label: 'İşlemler', count: p.data.recentTrades.length },
        { id: 'sertifikalar', label: 'Sertifikalar', count: p.data.certificates.length },
      ]} />
      <TabPanel idBase={base} id="paneller" value={p.tab}><Paneller {...p} /></TabPanel>
      <TabPanel idBase={base} id="baglantilar" value={p.tab}><Baglantilar {...p} /></TabPanel>
      <TabPanel idBase={base} id="islemler" value={p.tab}><Islemler {...p} /></TabPanel>
      <TabPanel idBase={base} id="sertifikalar" value={p.tab}><Sertifikalar {...p} /></TabPanel>
    </div>
  );
}
