'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { UserResponse } from '@gunes-payi/shared';
import { Badge } from '../Badge';
import { Button, buttonClass } from '../Button';
import { Card } from '../Card';
import { CopyButton } from '../CopyButton';
import { EmptyState } from '../EmptyState';
import { Icon } from '../Icon';
import { formatPoolShare, formatKwh2, formatMon4, formatPrice, kwhNum, priceNum, shortAddr, tlHint, formatTime } from '@/lib/format';
import { useSession } from '@/lib/session';
import { buyModeLabel } from './AlimKurali';
import { HesapKapi, SayfaBasi, roleOf } from './HesapView';
import { BaglantiKarti, PanelKarti, SertifikaKarti } from './Kartlar';
import { TxRow } from '../TxRow';
import { sellRuleSummary, minPriceText } from './SatisKurali';

const EkleKart = ({ href, title, text, label }: { href: string; title: string; text: string; label: string }) => (
  <article className="card empty add-card"><span className="icon-tile"><Icon name="plus" /></span><h3 className="h3">{title}</h3><p className="small muted">{text}</p><Link className={buttonClass({ variant: 'secondary', size: 'sm' })} href={href}>{label}</Link></article>
);

export function PanellerSayfasi() {
  return (
    <HesapKapi title="Panellerim">{({ data, marketName }) => (
      <>
        <SayfaBasi label={`${data.panels.length} panel`} title="Panellerim"><Link className={buttonClass({})} href="/panel/yeni"><Icon name="plus" />Panel ekle</Link></SayfaBasi>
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
    )}</HesapKapi>
  );
}

export function BaglantilarSayfasi() {
  return (
    <HesapKapi title="Tüketim noktalarım">{({ data, marketName }) => (
      <>
        <SayfaBasi label={`${data.connections.length} tüketim noktası`} title="Tüketim noktalarım"><Link className={buttonClass({})} href="/baglanti/yeni"><Icon name="plus" />Tüketim noktası ekle</Link></SayfaBasi>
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
    )}</HesapKapi>
  );
}

export function PazarSayfasiHesap() {
  return (
    <HesapKapi title="Pazar">{({ data, markets }) => {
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
                      {share && <div className="fee-line"><span>Havuz</span><b>{formatPoolShare(share.shares, share.totalShares, m.supplyWh)}</b></div>}
                      {trades.length > 0 ? <ul className="feed">{trades.map((t) => <TxRow key={t.id} icon="down" tile="yaprak" title={`Alım · ${kwhNum(t.wh)} kWh`} time={formatTime(t.at)} amount={formatMon4(t.total)} hash={t.tx.hash} explorerUrl={t.tx.explorerUrl} />)}</ul> : <p className="small muted">Bu pazarda henüz işlemin yok.</p>}
                    </section>
                  );
                })}
              </div>
              <div className="dash-col">
                {mine.map((m) => (
                  <section key={m.id} className="card card--data" aria-label={`${m.name} fiyat`}>
                    <div className="card__head"><div><h2 className="h3">Fiyat şimdi</h2><p className="small">{m.name}</p></div><span className="live">Canlı</span></div>
                    <div className="balance">{priceNum(m.currentPrice.mon)}<span className="unit">MON/kWh</span></div>
                    <div className="small">{tlHint(m.currentPrice)} · temsili</div>
                    <p style={{ marginTop: 'var(--s-3)' }}><Link className="link link--cta" href={`/pazar/${m.id}`}>Al, sat, grafiği gör</Link></p>
                  </section>
                ))}
              </div>
            </div>
          )}
        </>
      );
    }}</HesapKapi>
  );
}

export function SertifikalarSayfasi() {
  return (
    <HesapKapi title="Sertifikalarım">{({ data, marketName }) => (
      <>
        <SayfaBasi label={`${data.certificates.length} sertifika`} title="Sertifikalarım"><Link className={buttonClass({ variant: 'ghost' })} href="/hesabim">Bakiyeyi yak (Genel bakış)</Link></SayfaBasi>
        {data.certificates.length ? <div className="cards-2">{data.certificates.map((c) => <SertifikaKarti key={c.no} c={c} marketName={marketName(c.marketId)} />)}</div>
          : <Card><EmptyState title="Henüz sertifikan yok" image="/assets/maskot/gunes-yaprak.svg" action={<Link className={buttonClass({ variant: 'secondary' })} href="/hesabim">Bakiyeyi yak</Link>}>Cüzdandaki enerjiyi yaktığında zincirde bir kez kullanılan sertifika alırsın.</EmptyState></Card>}
      </>
    )}</HesapKapi>
  );
}

export function OtomasyonSayfasi() {
  return (
    <HesapKapi title="Otomasyon">{({ data, marketName }) => {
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
    }}</HesapKapi>
  );
}

export function AyarlarSayfasi() {
  const { user, signOut } = useSession();
  const router = useRouter();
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
            <Button variant="danger" onClick={() => { signOut(); router.push('/'); }}><Icon name="logout" />Çıkış yap</Button>
          </section>
        </div>
      )}
    </>
  );
}
export { formatKwh2 };
