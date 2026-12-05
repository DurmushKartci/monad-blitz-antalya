'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import type { Market, PoolSnapshot } from '@gunes-payi/shared';
import { api } from '@/lib/api';
import { kwhNum, priceNum, tlHint } from '@/lib/format';
import { LiveDot } from '../Badge';
import { Card } from '../Card';
import { Icon } from '../Icon';
import { PriceChart } from '../PriceChart';
import { Reveal } from '../Reveal';
import { landingCurve } from './landingCurve';

/** Landing için tek seferlik pazar verisi. Yüklenemezse markets=null → canlı bölümler gizlenir. */
function useLandingData() {
  const [markets, setMarkets] = useState<Market[] | null>(null);
  const [panels, setPanels] = useState(0);
  const [points, setPoints] = useState<PoolSnapshot[]>([]);
  const [hata, setHata] = useState(false);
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
    }).catch(() => { if (!off) { setMarkets(null); setHata(true); } });
    return () => { off = true; };
  }, []);
  return { markets, panels, points, hata };
}

const SAATLER = [0.05, 0.12, 0.3, 0.52, 0.74, 0.92, 1, 0.9, 0.68, 0.42, 0.18, 0.06];

/** Hero içindeki iki yüzen kart: bugün üretilen (mini çubuk grafik) ve anlık fiyat.
 *  Veri gelene kadar aynı boyutta iskelet çerçeve çizilir (düzen kaymaz); veri gelince içerik kart içinde belirir.
 *  Kartlar koreografinin 5. ve 6. adımıdır (hg sınıfı, bkz. HeroKoreografi). */
export function HeroKartlari() {
  const { markets, hata } = useLandingData();
  if (hata || (markets && markets.length === 0)) return null; // veri hiç gelmezse kartlar gizlenir (önceki davranış)
  const m = markets?.[0];
  const bos = !m;
  const toplam = markets ? markets.reduce((a, x) => a + x.supplyWh, 0) : 0;
  const bosCls = bos ? ' hero__float--bos' : '';
  return (
    <div className="hero__kartlar" aria-busy={bos}>
      <aside className={`card hero__float hero__float--l hg${bosCls}`} style={{ ['--i' as string]: 5 }} aria-label="Bugün üretilen">
        <div className="row row--between"><span className="label-mono">Bugün üretilen</span><span className="icon-tile icon-tile--gunes"><Icon name="sun" size="sm" /></span></div>
        <div className="balance balance--sm">{kwhNum(toplam)}<span className="unit">kWh</span></div>
        <div className="minibar" aria-hidden="true">{SAATLER.map((v, i) => <i key={i} style={{ height: `${Math.round(v * 100)}%` }} className={i === 6 ? 'is-now' : undefined} />)}</div>
        <div className="minibar__axis" aria-hidden="true"><span>06:00</span><span>12:00</span><span>18:00</span></div>
      </aside>
      <aside className={`card card--data hero__float hero__float--r hg${bosCls}`} style={{ ['--i' as string]: 6 }} aria-label="Anlık fiyat">
        <div className="row row--between"><span className="label-mono">Anlık fiyat</span><LiveDot /></div>
        <div className="balance balance--sm">{m ? priceNum(m.currentPrice.mon) : '0,00'}<span className="unit">MON/kWh</span></div>
        <div className="small">{m ? `${m.name} · ${tlHint(m.currentPrice)} · temsili` : 'Pazar · temsili'}</div>
        <div className="meter" aria-hidden="true"><span style={{ ['--p' as string]: m ? `${Math.min(100, Math.round((m.supplyWh / Math.max(m.refSupplyWh, 1)) * 50))}%` : '0%' }} /></div>
        <div className="small">Havuzdaki arz {m ? kwhNum(m.supplyWh) : '0'} kWh</div>
      </aside>
    </div>
  );
}

/** 4'lü rakam şeridi (referans: hero altı istatistikler). */
export function IstatistikSeridi() {
  const { markets, panels } = useLandingData();
  if (!markets || markets.length === 0) return null;
  const supply = markets.reduce((a, m) => a + m.supplyWh, 0);
  return (
    <section className="section section--tight" aria-label="Rakamlarla Güneş Payı">
      <div className="container">
        <Reveal className="stats-strip stats-strip--4">
          <div><div className="stats-strip__num">{markets.length}<span>pazar</span></div><p className="small muted">{markets.map((m) => m.name).join(' ve ')}</p></div>
          <div><div className="stats-strip__num">{panels}<span>panel</span></div><p className="small muted">Üretimi zincire yazılan</p></div>
          <div><div className="stats-strip__num">{kwhNum(supply)}<span>kWh</span></div><p className="small muted">Havuzlardaki toplam arz</p></div>
          <div><div className="stats-strip__num">15<span>dk</span></div><p className="small muted">Sayaç okuma aralığı</p></div>
        </Reveal>
        <p className="small muted note-temsili">Tüm rakamlar örnek demo verisidir.</p>
      </div>
    </section>
  );
}

/** İki sütun: "Payını hesapla" kaydırıcı kartı + açık temalı canlı fiyat grafiği. */
export function HesapVeCanli() {
  const { markets, points } = useLandingData();
  const [kwp, setKwp] = useState(6);
  const [tuketim, setTuketim] = useState(400);
  const first = markets?.[0];
  const curve = first ? landingCurve(points, first) : null;
  const fiyat = first?.currentPrice.mon ?? 1;
  const uretim = kwp * 125; // kWh/ay, temsili (güneşlenme ~4,2 saat/gün)
  const satis = uretim * 0.7;
  const gelir = satis * fiyat;
  const tasarruf = Math.min(tuketim, uretim * 0.3) * fiyat;
  const net = gelir + tasarruf;
  const f = (n: number) => n.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return (
    <section className="section section--tight" aria-labelledby="hesap-b">
      <div className="container live-grid">
        <Reveal className="calc-wrap"><Card className="calc-card">
          <div className="card__head"><div><h2 className="h3" id="hesap-b">Payını hesapla</h2><p className="small muted">Kaydırıcıları çatına göre ayarla.</p></div><span className="badge badge--uretim">Tahmini {f(net)} MON/ay</span></div>
          <div className="calc-sliders">
            <div><label className="row row--between small" htmlFor="kwp"><span>Panel gücü</span><b>{kwp} kWp</b></label>
              <input className="range" id="kwp" type="range" min={1} max={20} value={kwp} style={{ ['--val' as string]: `${((kwp - 1) / 19) * 100}%` }} onChange={(e) => setKwp(Number(e.target.value))} />
              <div className="range__scale"><span>1</span><span>10</span><span>20 kWp</span></div></div>
            <div><label className="row row--between small" htmlFor="tuk"><span>Aylık tüketim</span><b>{tuketim} kWh</b></label>
              <input className="range" id="tuk" type="range" min={0} max={1500} step={50} value={tuketim} style={{ ['--val' as string]: `${(tuketim / 1500) * 100}%` }} onChange={(e) => setTuketim(Number(e.target.value))} />
              <div className="range__scale"><span>0</span><span>750</span><span>1.500 kWh</span></div></div>
          </div>
          <div className="calc-out">
            <div><span className="label-mono">Aylık üretim</span><div className="balance balance--sm">{uretim.toLocaleString('tr-TR')}<span className="unit">kWh</span></div></div>
            <div><span className="label-mono">Satıştan gelir</span><div className="balance balance--sm">{f(gelir)}<span className="unit">MON</span></div></div>
            <div><span className="label-mono">Alımdan tasarruf</span><div className="balance balance--sm" style={{ color: 'var(--gok-koyu)' }}>{f(tasarruf)}<span className="unit">MON</span></div></div>
          </div>
          <p className="small muted">Temsili hesap: üretimin %70'i havuza satılır, %30'u kendi tüketimine gider; fiyat {priceNum(fiyat)} MON/kWh. Gerçek elektrik ticareti değildir.</p>
        </Card></Reveal>
        {first && (
          <Reveal className="calc-wrap" delay={90}><Card className="live-roof">
            <div className="card__head"><div><h2 className="h3">Pazar canlı</h2><p className="small">{first.name} · son 24 saat</p>{curve?.representative && <p className="small muted">Temsili gün eğrisi</p>}</div><LiveDot /></div>
            <div className="balance">{priceNum(first.currentPrice.mon)}<span className="unit">MON/kWh</span></div>
            {curve && <PriceChart points={curve.points} smooth title={curve.representative ? 'Temsili gün eğrisi: fiyat ve arz' : 'Yumuşatılmış fiyat ve arz'} readoutPoint={{ marketId: first.id, at: first.updatedAt, price: first.currentPrice, supplyWh: first.supplyWh }} />}
            <div className="card__foot"><Link className="link link--cta" href={`/pazar/${encodeURIComponent(first.id)}`}>Pazarı gör</Link></div>
          </Card></Reveal>
        )}
      </div>
    </section>
  );
}
