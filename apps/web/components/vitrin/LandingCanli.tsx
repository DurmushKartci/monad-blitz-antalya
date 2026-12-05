'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import type { Market, PoolSnapshot } from '@gunes-payi/shared';
import { api } from '@/lib/api';
import { KIND_ICON, KIND_LABEL, kwhNum, priceNum, tlHint } from '@/lib/format';
import { LiveDot } from '../Badge';
import { Card } from '../Card';
import { Icon } from '../Icon';
import { PriceChart } from '../PriceChart';

/** Landing için tek seferlik pazar verisi. Yüklenemezse markets=null → canlı bölümler gizlenir. */
function useLandingData() {
  const [markets, setMarkets] = useState<Market[] | null>(null);
  const [panels, setPanels] = useState(0);
  const [points, setPoints] = useState<PoolSnapshot[]>([]);
  useEffect(() => {
    let off = false;
    api.markets().then(async (r) => {
      if (off) return;
      setMarkets(r.markets);
      const details = await Promise.allSettled(r.markets.map((m) => api.market(m.id)));
      if (off) return;
      setPanels(details.reduce((n, d) => n + (d.status === 'fulfilled' ? d.value.panels.length : 0), 0));
      const first = r.markets[0];
      if (first) api.priceHistory(first.id).then((h) => !off && setPoints(h.points)).catch(() => {});
    }).catch(() => { if (!off) setMarkets(null); });
    return () => { off = true; };
  }, []);
  return { markets, panels, points };
}

/** Hero içindeki iki yüzen kart: havuzdaki arz ve anlık fiyat. */
export function HeroKartlari() {
  const { markets } = useLandingData();
  const m = markets?.[0];
  if (!m) return null;
  return (
    <div className="hero__kartlar">
      <aside className="card hero__float hero__float--l" aria-label="Havuzdaki arz">
        <div className="label-mono">Havuzdaki arz</div>
        <div className="balance balance--sm">{kwhNum(m.supplyWh)}<span className="unit">kWh</span></div>
        <div className="small muted">{m.name} · örnek veri</div>
      </aside>
      <aside className="card card--data hero__float hero__float--r" aria-label="Anlık fiyat">
        <div className="row row--between"><span className="label-mono">Anlık fiyat</span><LiveDot /></div>
        <div className="balance balance--sm">{priceNum(m.currentPrice.mon)}<span className="unit">MON/kWh</span></div>
        <div className="small">{tlHint(m.currentPrice)} · temsili</div>
      </aside>
    </div>
  );
}

/** Rakamlar şeridi + canlı fiyat şeridi + fiyat grafiği; veri yoksa hiçbiri çizilmez. */
export function CanliBolum() {
  const { markets, panels, points } = useLandingData();
  if (!markets || markets.length === 0) return null;
  const supply = markets.reduce((a, m) => a + m.supplyWh, 0);
  const first = markets[0];
  return (
    <>
      <section className="section section--tight" aria-label="Canlı fiyat şeridi">
        <div className="container">
          <div className="price-strip">
            {markets.map((m) => (
              <Link key={m.id} href={`/pazar/${encodeURIComponent(m.id)}`} className="card card--data">
                <div className="row row--between"><span className="label-mono"><Icon name={KIND_ICON[m.kind]} size="sm" /> {m.name} · {KIND_LABEL[m.kind]}</span><LiveDot /></div>
                <div className="balance">{priceNum(m.currentPrice.mon)}<span className="unit">MON/kWh</span></div>
                <div className="small">{tlHint(m.currentPrice)} · temsili · arz {kwhNum(m.supplyWh)} kWh</div>
              </Link>
            ))}
          </div>
        </div>
      </section>
      <section className="section section--tight" aria-label="Rakamlarla Güneş Payı">
        <div className="container">
          <div className="card stats-card">
            <div className="stats-strip">
              <div><div className="stats-strip__num">{markets.length}<span>pazar</span></div><p className="small muted">{markets.map((m) => m.name).join(' ve ')}</p></div>
              <div><div className="stats-strip__num">{panels}<span>panel</span></div><p className="small muted">Pazarlara bağlı, üretimi zincire yazılan</p></div>
              <div><div className="stats-strip__num">{kwhNum(supply)}<span>kWh</span></div><p className="small muted">Havuzlardaki toplam arz</p></div>
            </div>
            <p className="small muted note-temsili">Tüm rakamlar örnek demo verisidir.</p>
          </div>
        </div>
      </section>
      <section className="section" aria-labelledby="canli">
        <div className="container">
          <div className="section__head">
            <span className="label-mono">Canlı pazar</span>
            <h2 className="h1" id="canli">Fiyatı kimse belirlemez, eğri belirler.</h2>
          </div>
          <Card>
            <div className="card__head"><div><h3 className="h3">{first.name}: son 24 saat</h3><p className="small muted">Havuzda {kwhNum(first.supplyWh)} kWh var; fiyat {priceNum(first.currentPrice.mon)} MON/kWh.</p></div><LiveDot /></div>
            {points.length > 1 && <PriceChart points={points} />}
            <div className="card__foot"><Link className="link link--cta" href={`/pazar/${encodeURIComponent(first.id)}`}>Pazarı gör</Link></div>
          </Card>
        </div>
      </section>
    </>
  );
}
