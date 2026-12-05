'use client';
import { useId, useState } from 'react';
import type { PoolSnapshot } from '@gunes-payi/shared';
import { formatTime, kwhNum, priceNum } from '@/lib/format';

const W = 640, H = 300, L = 52, R = 596, T = 20, B = 262;

/**
 * 24 saatlik fiyat (çizgi, sol eksen MON/kWh) ve arz (alan, sağ eksen kWh) grafiği; elle SVG.
 * points: PoolSnapshot[] (priceHistory.points). Üzerine gelince/dokununca değer ipucu gösterir.
 */
export function PriceChart({ points, title = 'Son 24 saat fiyat ve arz' }: { points: PoolSnapshot[]; title?: string }) {
  const uid = useId();
  const [hover, setHover] = useState<number | null>(null);
  if (points.length < 2) return null;
  const prices = points.map((p) => p.price.mon);
  const supplies = points.map((p) => p.supplyWh / 1000);
  const pMin = Math.min(...prices), pMax = Math.max(...prices);
  const pad = (pMax - pMin || pMax || 1) * 0.12;
  const lo = Math.max(0, pMin - pad), hi = pMax + pad;
  const sMax = Math.max(...supplies, 1) * 1.1;
  const x = (i: number) => L + (i / (points.length - 1)) * (R - L);
  const yP = (v: number) => B - ((v - lo) / (hi - lo || 1)) * (B - T);
  const yS = (v: number) => B - (v / sMax) * (B - T);
  const line = points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${yP(p.price.mon).toFixed(1)}`).join(' ');
  const area = `${points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${yS(p.supplyWh / 1000).toFixed(1)}`).join(' ')} L${R} ${B} L${L} ${B} Z`;
  const yTicks = [0, 1, 2, 3].map((k) => lo + ((hi - lo) * k) / 3);
  const step = Math.max(1, Math.round(points.length / 6));
  const xTicks = points.map((p, i) => ({ i, p })).filter(({ i }) => i % step === 0);
  const last = points.length - 1;
  const first = points[0], end = points[last];
  const alt = `${title}: fiyat ${priceNum(first.price.mon)} MON/kWh değerinden ${priceNum(end.price.mon)} MON/kWh değerine geldi; en düşük ${priceNum(pMin)}, en yüksek ${priceNum(pMax)}. Arz ${kwhNum(points[0].supplyWh)} kWh ile ${kwhNum(Math.max(...points.map((p) => p.supplyWh)))} kWh arasında.`;

  function move(e: React.PointerEvent<SVGSVGElement>) {
    const r = e.currentTarget.getBoundingClientRect();
    const vx = ((e.clientX - r.left) / r.width) * W;
    setHover(Math.min(last, Math.max(0, Math.round(((vx - L) / (R - L)) * last))));
  }
  const h = hover ?? last;
  const hp = points[h];

  return (
    <div>
      <div className="chart-wrap">
        <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-labelledby={`${uid}-t`} onPointerMove={move} onPointerLeave={() => setHover(null)} style={{ touchAction: 'pan-y' }}>
          <title id={`${uid}-t`}>{alt}</title>
          {yTicks.map((v, k) => (
            <g key={k}><line className="chart__grid" x1={L} x2={R} y1={yP(v)} y2={yP(v)} /><text className="chart__axis" x={L - 8} y={yP(v) + 4} textAnchor="end">{priceNum(v)}</text></g>
          ))}
          {xTicks.map(({ i, p }) => <text key={i} className="chart__axis" x={x(i)} y={284} textAnchor="middle">{formatTime(p.at)}</text>)}
          <text className="chart__axis" x={4} y={10}>MON/kWh</text>
          <text className="chart__axis" x={W - 4} y={10} textAnchor="end">Arz kWh · ort. {kwhNum(Math.round(supplies.reduce((a, b) => a + b, 0) / supplies.length * 1000))}</text>
          <path className="chart__area chart__area--gunes" d={area} />
          <path className="chart__line" d={line} />
          <line className="chart__guide" x1={x(h)} x2={x(h)} y1={T} y2={B} />
          <circle className="chart__dot" cx={x(h)} cy={yP(hp.price.mon)} r={6} />
        </svg>
        <div className="chart-tip" style={{ left: `${Math.min(88, Math.max(12, (x(h) / W) * 100))}%`, top: `${(yP(hp.price.mon) / H) * 100}%` }} aria-hidden="true">
          {formatTime(hp.at)} · <b>{priceNum(hp.price.mon)} MON/kWh</b> · {kwhNum(hp.supplyWh)} kWh
        </div>
      </div>
      <div className="legend"><span><i className="k-gok" />Fiyat (MON/kWh)</span><span><i />Havuzdaki arz (kWh)</span></div>
    </div>
  );
}
