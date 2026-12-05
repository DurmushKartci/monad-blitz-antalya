import Link from 'next/link';
import { requireAccount } from '@/lib/server-api';
import { SignOutButton } from './SignOutButton';
import { LiveBadge } from './LiveStatus';
import type { UserResponse } from '@gunes-payi/shared';
import { Badge } from '@/components/Badge';
import { Button, buttonClass } from '@/components/Button';
import { Card } from '@/components/Card';
import { CopyButton } from '@/components/CopyButton';
import { EmptyState } from '@/components/EmptyState';
import { Icon } from '@/components/Icon';
import { formatPoolShare, formatKwh2, formatMon4, formatPrice, kwhNum, priceNum, shortAddr, tlHint, formatTime } from '@/lib/format';
import { buyModeLabel } from '@/lib/rule-labels';
import { SayfaBasi, roleOf } from './AccountData';
import { BaglantiKarti, PanelKarti, SertifikaKarti } from './AccountCards';
import { TxRow } from '@/components/TxRow';
import { sellRuleSummary, minPriceText } from '@/lib/rule-labels';

const EkleKart = ({ href, title, text, label }: { href: string; title: string; text: string; label: string }) => (
  <article className="card empty add-card"><span className="icon-tile"><Icon name="plus" /></span><h3 className="h3">{title}</h3><p className="small muted">{text}</p><Link className={buttonClass({ variant: 'secondary', size: 'sm' })} href={href}>{label}</Link></article>
);

export async function PanellerSayfasi() {
  const { data, markets } = await requireAccount("/hesabim/paneller");
  const marketName = (id: string) => markets.find(m => m.id === id)?.name ?? id;
  return (
    <>
      <>
        <SayfaBasi label={`${data.panels.length} panel`} title="Panellerim"><Link className={buttonClass({})} href="/panel/yeni"><Icon name="plus" />Panel ekle</Link></SayfaBasi>
        <p className="small muted">Panelin üretir ve satar; tüketim noktan kullanır ve alır.</p>
        {data.panels.length === 0 && roleOf(data) !== 'producer' && roleOf(data) !== 'both' ? (
          <Card><EmptyState title="Henüz panelin yok" action={<Link className={buttonClass({})} href="/panel/yeni">Panel ekle</Link>}>
            {data.connections.length ? 'Yalnız tüketici hesabısın. Çatında panel varsa ekleyip üretimini satabilirsin.' : 'Panelini ve sayaç adresini tanımla; pazar yöneticisi onaylar.'}</EmptyState></Card>
        ) : (
          <div className="cards-2">
            {data.panels.map((p) => <PanelKarti key={p.id} panel={p} marketName={marketName(p.marketId)} />)}
            <EkleKart href="/panel/yeni" title="Yeni panel ekle" text="Başka bir çatı ya da pazar için." label="Panel ekle" />
          </div>
        )}
      </>
    </>
  );
}

export async function BaglantilarSayfasi() {
  const { data, markets } = await requireAccount("/hesabim/baglantilar");
  const marketName = (id: string) => markets.find(m => m.id === id)?.name ?? id;
  return (
    <>
      <>
        <SayfaBasi label={`${data.connections.length} tüketim noktası`} title="Tüketim noktalarım"><Link className={buttonClass({})} href="/baglanti/yeni"><Icon name="plus" />Tüketim noktası ekle</Link></SayfaBasi>
        <p className="small muted">Panelin üretir ve satar; tüketim noktan kullanır ve alır.</p>
        {data.connections.length === 0 ? (
          <Card><EmptyState title="Henüz tüketim noktan yok" action={<Link className={buttonClass({})} href="/baglanti/yeni">Tüketim noktası ekle</Link>}>
            Ev, dükkân ya da tesis ekleyip otomatik alım kuralı kur.</EmptyState></Card>
        ) : (
          <div className="cards-2">
            {data.connections.map((c) => <BaglantiKarti key={c.id} c={c} marketName={marketName(c.marketId)} />)}
            <EkleKart href="/baglanti/yeni" title="Tüketim noktası ekle" text="Ev, dükkân ya da tesis." label="Tüketim noktası ekle" />
          </div>
        )}
      </>
    </>
  );
}

export async function PazarSayfasiHesap() {
  const { data, markets } = await requireAccount("/hesabim/pazar");
  const marketName = (id: string) => markets.find(m => m.id === id)?.name ?? id;
      const ids = [...new Set([...data.panels.map((p) => p.marketId), ...data.connections.map((c) => c.marketId), ...data.balances.map((b) => b.marketId), ...data.poolShares.map((p) => p.marketId)])];
      const mine = markets.filter((m) => ids.includes(m.id));
      return (
        <>
          <SayfaBasi label={`${mine.length} pazar`} title="Pazarım"><Link className={buttonClass({ variant: 'ghost' })} href="/pazarlar">Tüm pazarlar</Link></SayfaBasi>
          {mine.length === 0 ? (
            <Card><EmptyState title="Henüz bir pazara bağlı değilsin" action={<Link className={buttonClass({})} href="/pazarlar">Pazarlara göz at</Link>}>Panel ya da tüketim noktası eklediğinde pazarın burada görünür.</EmptyState></Card>
          ) : (
            <div className="dash-grid">
              <div className="dash-col">
                {mine.map((m) => {
                  const share = data.poolShares.find((p) => p.marketId === m.id);
                  const trades = data.recentTrades.filter((t) => t.marketId === m.id).slice(0, 5);
                  return (
                    <section key={m.id} className="card" aria-label={m.name}>
                      <div className="card__head"><div><h2 className="h3">{m.name}</h2><p className="small muted">Havuzda {kwhNum(m.supplyWh)} kWh · taban {formatPrice(m.floor)} · tavan {formatPrice(m.cap)}</p></div><Link className={buttonClass({ size: 'sm' })} href={`/pazar/${m.id}`}>Pazarı aç</Link></div>
                      <div className="fee-line"><span>{formatPoolShare(share?.shares ?? '0', share?.totalShares ?? '0', m.supplyWh)}</span></div>
                      {trades.length > 0 ? <ul className="feed">{trades.map((t) => <TxRow key={t.id} icon="down" tile="yaprak" title={`Alım · ${kwhNum(t.wh)} kWh`} time={formatTime(t.at)} amount={formatMon4(t.total)} hash={t.tx.hash} explorerUrl={t.tx.explorerUrl} />)}</ul> : <p className="small muted">Bu pazarda henüz işlemin yok.</p>}
                    </section>
                  );
                })}
              </div>
              <div className="dash-col">
                {mine.map((m) => (
                  <section key={m.id} className="card card--data" aria-label={`${m.name} fiyat`}>
                    <div className="card__head"><div><h2 className="h3">Zincir fiyatı</h2><p className="small">{m.name}</p></div><LiveBadge /></div>
                    <div className="balance">{priceNum(m.currentPrice.mon)}<span className="unit">MON/kWh</span></div>
                    <div className="small">Fiyat MON cinsindendir.</div>
                    <p style={{ marginTop: 'var(--s-3)' }}><Link className="link link--cta" href={`/pazar/${m.id}`}>Al, sat, grafiği gör</Link></p>
                  </section>
                ))}
              </div>
            </div>
          )}
        </>
      );

}

export async function SertifikalarSayfasi() {
  const { data, markets } = await requireAccount("/hesabim/sertifikalar");
  const marketName = (id: string) => markets.find(m => m.id === id)?.name ?? id;
  return (
    <>
      <>
        <SayfaBasi label={`${data.certificates.length} sertifika`} title="Sertifikalarım"><Link className={buttonClass({ variant: 'ghost' })} href="/hesabim">Bakiyeyi yak (Genel bakış)</Link></SayfaBasi>
        {data.certificates.length ? <div className="cards-2">{data.certificates.map((c) => <SertifikaKarti key={c.no} c={c} marketName={marketName(c.marketId)} />)}</div>
          : <Card><EmptyState title="Henüz sertifikan yok" image="/assets/maskot/gunes-yaprak.svg" action={<Link className={buttonClass({ variant: 'secondary' })} href="/hesabim">Bakiyeyi yak</Link>}>Cüzdandaki enerjiyi yaktığında zincirde bir kez kullanılan sertifika alırsın.</EmptyState></Card>}
      </>
    </>
  );
}

export async function OtomasyonSayfasi() {
  const { data, markets } = await requireAccount("/hesabim/otomasyon");
  const marketName = (id: string) => markets.find(m => m.id === id)?.name ?? id;
      const budget = data.connections.reduce((a, c) => a + c.rule.deposit.mon, 0);
      return (
        <>
          <SayfaBasi label={`${data.panels.length + data.connections.length} kural`} title="Otomasyon kuralları" />
          <div className="dash-grid">
            <div className="dash-col">
              <section className="card" aria-labelledby="sk"><div className="card__head"><h2 className="h3" id="sk">Satış kuralları</h2><Badge tone="uretim">{data.panels.length}</Badge></div>
                {data.panels.length ? <ul className="rule-list">{data.panels.map((p) => (
                  <li key={p.id}><div className="row row--between"><div><span className="body-strong">{p.name}</span><br /><span className="small muted">{sellRuleSummary(p.rule)} · en az {minPriceText(p.rule)} · {marketName(p.marketId)}</span></div><Link className={buttonClass({ variant: 'ghost', size: 'sm' })} href={`/panel/${p.id}`}>Düzenle</Link></div></li>))}</ul>
                  : <p className="small muted">Panelin yok. Satış kuralı panel eklediğinde oluşur. <Link className="link" href="/panel/yeni">Panel ekle</Link></p>}
              </section>
              <section className="card" aria-labelledby="ak"><div className="card__head"><h2 className="h3" id="ak">Alım kuralları</h2><Badge tone="bilgi">{data.connections.length}</Badge></div>
                {data.connections.length ? <ul className="rule-list">{data.connections.map((c) => (
                  <li key={c.id}><div className="row row--between"><div><span className="body-strong">{c.name} · {buyModeLabel(c.rule.mode)}</span><br /><span className="small muted">Tavan {formatPrice(c.rule.maxPrice)} · günlük {formatMon4(c.rule.dailyBudget)} · bütçe {formatMon4(c.rule.deposit)}</span></div><Link className={buttonClass({ variant: 'ghost', size: 'sm' })} href={`/baglanti/${c.id}`}>Düzenle</Link></div></li>))}</ul>
                  : <p className="small muted">Tüketim noktan yok. Alım kuralı tüketim noktası eklediğinde oluşur. <Link className="link" href="/baglanti/yeni">Tüketim noktası ekle</Link></p>}
              </section>
            </div>
            <div className="dash-col">
              <section className="card card--data" aria-labelledby="bt"><div className="card__head"><h2 className="h3" id="bt">Otomasyon bütçesi</h2><Icon name="lock" /></div>
                <div className="balance">{budget.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 4 })}<span className="unit">MON</span></div>
                <div className="small">{data.connections.length ? 'Bütçe tüketim noktası sayfasından yatırılır ya da çekilir.' : 'Bütçe tüketim noktası eklediğinde başlar.'}</div></section>
            </div>
          </div>
        </>
      );

}

export async function AyarlarSayfasi() {
  const { data } = await requireAccount('/hesabim/ayarlar');
  const user = data.user;
  return (
    <>
      <SayfaBasi label="Hesap" title="Ayarlar"><Badge tone="bilgi">Daha fazlası yakında</Badge></SayfaBasi>
      {user && (
        <div className="dash-grid">
          <section className="card" aria-labelledby="pf"><h2 className="h3" id="pf" style={{ marginBottom: 'var(--s-3)' }}>Profil ve cüzdan</h2>
            <div className="point-card__rows">
              <div className="fee-line"><span className="muted">Ad</span><b>{user.name}</b></div>
              <div className="fee-line"><span className="muted">E-posta</span><b>{user.email}</b></div>
              <div className="fee-line"><span className="muted">Cüzdan adresi</span><b className="row"><span className="mono" title={user.walletAddress}>{shortAddr(user.walletAddress)}</span><CopyButton value={user.walletAddress} /></b></div>
              <div className="fee-line"><span className="muted">Ağ</span><b>Monad testnet</b></div>
            </div>
          </section>
          <section className="card" aria-labelledby="ot"><h2 className="h3" id="ot" style={{ marginBottom: 'var(--s-3)' }}>Oturum</h2>
            <p className="small muted" style={{ marginBottom: 'var(--s-3)' }}>Cüzdan emanetlidir ve yalnız demo içindir; gerçek para yoktur.</p>
            <SignOutButton />
          </section>
        </div>
      )}
    </>
  );
}
export { formatKwh2 };
