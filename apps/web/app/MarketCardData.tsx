'use client';
import { useLive } from '@/lib/live';
import Link from 'next/link';
import type { Market, PoolSnapshot } from '@gunes-payi/shared';
import { Badge, LiveDot } from '@/components/Badge';
import { Icon } from '@/components/Icon';
import { KIND_ICON, KIND_LABEL, kwhNum, priceNum, tlHint } from '@/lib/format';
import { Sparkline } from '@/components/vitrin/Sparkline';

/** Pazar kartı: ad, tür, anlık fiyat (+ temsili TL), havuzdaki arz, panel/bağlantı sayısı, gün içi çizgi. Tüm kart bağlantıdır. */
export function MarketCard({ market, panels, connections, history }: { market: Market; panels?: number; connections?: number; history?: PoolSnapshot[] }) {
  const { online } = useLive();
  return (
    <Link className="card market-card market-link" href={`/pazar/${encodeURIComponent(market.id)}`}>
      <div className="row row--between">
        <span className={`icon-tile${market.kind === 'site' ? ' icon-tile--gunes' : ''}`}><Icon name={KIND_ICON[market.kind]} size="lg" /></span>
        <LiveDot online={online} />
      </div>
      <h3 className="h3">{market.name}</h3>
      <div>
        <div className="market-card__price"><span className="balance">{priceNum(market.currentPrice.mon)}</span><span className="unit">MON/kWh</span></div>
        <div className="small muted">{tlHint(market.currentPrice)} · temsili</div>
      </div>
      <div className="market-card__stats">
        <span className="muted">Havuzdaki arz</span><b>{kwhNum(market.supplyWh)} kWh</b>
        {panels !== undefined && <><span className="muted">Paneller</span><b>{panels}</b></>}
        {connections !== undefined && <><span className="muted">Bağlantı noktaları</span><b>{connections}</b></>}
      </div>
      {history && <Sparkline points={history} />}
      <Badge>{KIND_LABEL[market.kind]}</Badge>
    </Link>
  );
}
