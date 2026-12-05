'use client';
import Link from 'next/link';
import { useLive } from '@/lib/live';
import { LiveDot } from '@/components/Badge';
import { buttonClass } from '@/components/Button';
import { Card } from '@/components/Card';
import { EmptyState } from '@/components/EmptyState';
import { TxRow } from '@/components/TxRow';
import { HesapKapi, SayfaBasi } from '@/components/hesap/HesapView';
import { formatMon4, formatPrice, kwhNum, priceNum, tlHint, formatTime } from '@/lib/format';
export function PazarSayfasiHesap() {
  const { online } = useLive();
  return (
    <HesapKapi title="Pazar">{({ data, markets }) => {
      const ids = [...new Set([...data.panels.map((p) => p.marketId), ...data.connections.map((c) => c.marketId), ...data.balances.map((b) => b.marketId), ...data.poolShares.map((p) => p.marketId)])];
      const mine = markets.filter((m) => ids.includes(m.id));
      return (
        <>
          <SayfaBasi label={`${mine.length} pazar`} title="Pazarım"><Link className={buttonClass({ variant: 'ghost' })} href="/pazarlar">Tüm pazarlar</Link></SayfaBasi>
          {mine.length === 0 ? (
            <Card><EmptyState title="Henüz bir pazara bağlı değilsin" action={<Link className={buttonClass({})} href="/pazarlar">Pazarlara göz at</Link>}>Panel ya da bağlantı noktası eklediğinde pazarın burada görünür.</EmptyState></Card>
          ) : (
            <div className="dash-grid">
              <div className="dash-col">
                {mine.map((m) => {
                  const share = data.poolShares.find((p) => p.marketId === m.id);
                  const trades = data.recentTrades.filter((t) => t.marketId === m.id).slice(0, 5);
                  return (
                    <section key={m.id} className="card" aria-label={m.name}>
                      <div className="card__head"><div><h2 className="h3">{m.name}</h2><p className="small muted">Havuzda {kwhNum(m.supplyWh)} kWh · taban {formatPrice(m.floor)} · tavan {formatPrice(m.cap)}</p></div><Link className={buttonClass({ size: 'sm' })} href={`/pazar/${m.id}`}>Pazarı aç</Link></div>
                      {share && <div className="fee-line"><span>Havuz payın</span><b>{Number(share.shares).toLocaleString('tr-TR')} / {Number(share.totalShares).toLocaleString('tr-TR')}</b></div>}
                      {trades.length > 0 ? <ul className="feed">{trades.map((t) => <TxRow key={t.id} icon="down" tile="yaprak" title={`Alım · ${kwhNum(t.wh)} kWh`} time={formatTime(t.at)} amount={formatMon4(t.total)} hash={t.tx.hash} explorerUrl={t.tx.explorerUrl} />)}</ul> : <p className="small muted">Bu pazarda henüz işlemin yok.</p>}
                    </section>
                  );
                })}
              </div>
              <div className="dash-col">
                {mine.map((m) => (
                  <section key={m.id} className="card card--data" aria-label={`${m.name} fiyat`}>
                    <div className="card__head"><div><h2 className="h3">Zincir fiyatı</h2><p className="small">{m.name}</p></div><LiveDot online={online} /></div>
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

