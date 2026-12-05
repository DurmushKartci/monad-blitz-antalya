'use client';
import { useId, useState } from 'react';
import type { PoolSnapshot } from '@gunes-payi/shared';
import { monotonePath } from './vitrin/landingCurve';
import { formatTime, kwhNum, priceNum } from '@/lib/format';

const axisNum = (v: number) => new Intl.NumberFormat('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(v);

// Optional history metadata stays local until the shared contract exposes it.
export type ChartPoint = PoolSnapshot & {
  demoTime?: string | null; blockNumber?: string | number; windowId?: string | number;
};

export function priceAxisFormatter(ticks: number[]) {
  const gap = Math.min(...ticks.slice(1).map((v, i) => Math.abs(v - ticks[i])).filter((v) => v > 0));
  const digits = Number.isFinite(gap) ? Math.min(12, Math.max(2, 1 - Math.floor(Math.log10(gap)))) : 4;
  return new Intl.NumberFormat('tr-TR', { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

/** Keep the final state of adjacent settlement updates, independently per series. */
export function coalescePoints(points: ChartPoint[]): ChartPoint[] {
  const result: ChartPoint[] = [];
  for (const point of points) {
    const previous = result[result.length - 1];
    const sameGroup = previous && (['blockNumber', 'windowId'] as const).some((key) =>
      point[key] != null && point[key] === previous[key]);
    const delta = previous ? Date.parse(point.at) - Date.parse(previous.at) : Infinity;
    if (previous && previous.marketId === point.marketId && !!previous.projected === !!point.projected &&
      (sameGroup || (delta >= 0 && delta < 1000))) result[result.length - 1] = point;
    else result.push(point);
  }
  return result;
}

export const chartTime = (point: ChartPoint) => Date.parse(point.demoTime ?? point.at);

/** Ticks are positioned in time, rather than repeating a label for each sample. */
export function timeTicks(start: number, end: number) {
  const span = end - start;
  const intervals = [1000, 5000, 15000, 30000, 60000, 300000, 900000, 1800000, 3600000, 10800000, 21600000, 43200000, 86400000];
  const step = intervals.find((v) => v >= span / 5) ?? Math.ceil(span / 5 / 86400000) * 86400000;
  const formatter = new Intl.DateTimeFormat('tr-TR', {
    timeZone: 'Europe/Istanbul', hour: '2-digit', minute: '2-digit',
    ...(step < 60000 ? { second: '2-digit' as const } : {}),
    ...(span >= 86400000 ? { day: '2-digit' as const, month: '2-digit' as const } : {}),
  });
  const ticks = [];
  for (let time = Math.ceil(start / step) * step; time <= end; time += step) {
    ticks.push({ time, label: formatter.format(time) });
  }
  return ticks;
}

export function pricePath(points: ChartPoint[], x: (p: ChartPoint) => number, y: (v: number) => number, step: boolean) {
  return points.map((p, i) => `${i ? (step ? 'H' : 'L') : 'M'}${x(p).toFixed(1)}${i && step ? ' V' : ' '}${y(p.price.mon).toFixed(1)}`).join(' ');
}

const W = 640, H = 300, L = 52, R = 596, T = 20, B = 262;

/**
 * 24 saatlik fiyat (çizgi, sol eksen MON/kWh) ve arz (alan, sağ eksen kWh) grafiği; elle SVG.
 * points: PoolSnapshot[] (priceHistory.points). Üzerine gelince/dokununca değer ipucu gösterir.
 */
export function PriceChart({ points, title = 'Son 24 saat fiyat ve arz', smooth = false, readoutPoint }: { points: ChartPoint[]; title?: string; smooth?: boolean; readoutPoint?: PoolSnapshot }) {
  const uid = useId();
  const [hover, setHover] = useState<number | null>(null);
  const chain = smooth ? points : coalescePoints(points.filter((p) => !p.projected));
  const projected = smooth ? [] : coalescePoints(points.filter((p) => p.projected));
  points = [...chain, ...projected].sort((a, b) => chartTime(a) - chartTime(b));
  if (points.length < 2) return null;
  const prices = points.map((p) => p.price.mon);
  const supplies = points.map((p) => p.supplyWh / 1000);
  const pMin = Math.min(...prices), pMax = Math.max(...prices);
  const pad = (pMax - pMin || pMax || 1) * 0.12;
  const lo = Math.max(0, pMin - pad), hi = pMax + pad;
  const sMax = Math.max(...supplies, 1) * 1.1;
  const start = chartTime(points[0]), finish = chartTime(points[points.length - 1]);
  const xTime = (time: number) => L + ((time - start) / (finish - start || 1)) * (R - L);
  const x = (i: number) => xTime(chartTime(points[i]));
  const yP = (v: number) => B - ((v - lo) / (hi - lo || 1)) * (B - T);
  const yS = (v: number) => B - (v / sMax) * (B - T);
  const hasProjection = projected.length > 0;
  const line = smooth ? monotonePath(chain.map((p) => [xTime(chartTime(p)), yP(p.price.mon)])) : pricePath(chain, (p) => xTime(chartTime(p)), yP, hasProjection);
  const projectionLine = pricePath(projected, (p) => xTime(chartTime(p)), yP, false);
  const supplyPoints = chain.length ? chain : projected;
  const area = `${smooth ? monotonePath(supplyPoints.map((p) => [xTime(chartTime(p)), yS(p.supplyWh / 1000)])) : supplyPoints.map((p, i) => `${i ? 'L' : 'M'}${xTime(chartTime(p)).toFixed(1)} ${yS(p.supplyWh / 1000).toFixed(1)}`).join(' ')} L${xTime(chartTime(supplyPoints[supplyPoints.length - 1]))} ${B} L${xTime(chartTime(supplyPoints[0]))} ${B} Z`;
  const yTicks = [0, 1, 2, 3].map((k) => lo + ((hi - lo) * k) / 3);
  const priceAxis = priceAxisFormatter(yTicks);
  const xTicks = timeTicks(start, finish);
  const last = points.length - 1;
  const first = points[0], end = points[last];
  const alt = `${title}: fiyat ${priceNum(first.price.mon)} MON/kWh değerinden ${priceNum(end.price.mon)} MON/kWh değerine geldi; en düşük ${priceNum(pMin)}, en yüksek ${priceNum(pMax)}. Arz ${kwhNum(points[0].supplyWh)} kWh ile ${kwhNum(Math.max(...points.map((p) => p.supplyWh)))} kWh arasında.`;

  function move(e: React.PointerEvent<SVGSVGElement>) {
    const r = e.currentTarget.getBoundingClientRect();
    const vx = ((e.clientX - r.left) / r.width) * W;
    const time = start + ((vx - L) / (R - L)) * (finish - start);
    setHover(points.reduce((nearest, p, i) => Math.abs(chartTime(p) - time) < Math.abs(chartTime(points[nearest]) - time) ? i : nearest, 0));
  }
  const h = Math.min(hover ?? last, last);
  const hp = points[h];
  const readout = readoutPoint ?? hp;

  return (
    <div>
      <p className="small chart-readout" aria-hidden="true">{formatTime(readout.demoTime ?? readout.at)} · {hasProjection ? `${hp.projected ? 'Öngörülen fiyat' : 'Zincir fiyatı'} ` : ''}<b>{priceNum(readout.price.mon)} MON/kWh</b> · arz {kwhNum(readout.supplyWh)} kWh</p>
      <div className="chart-wrap">
        <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-labelledby={`${uid}-t`} onPointerMove={move} onPointerLeave={() => setHover(null)} style={{ touchAction: 'pan-y' }}>
          <title id={`${uid}-t`}>{alt}</title>
          {yTicks.map((v, k) => (
            <g key={k}><line className="chart__grid" x1={L} x2={R} y1={yP(v)} y2={yP(v)} /><text className="chart__axis" x={L - 8} y={yP(v) + 4} textAnchor="end">{priceAxis.format(v)}</text></g>
          ))}
          {xTicks.map(({ time, label }) => <text key={time} className="chart__axis" x={xTime(time)} y={284} textAnchor="middle">{label}</text>)}
          <text className="chart__axis" x={4} y={10}>MON/kWh</text>
          <text className="chart__axis" x={W - 4} y={10} textAnchor="end">Alan: arz, en çok {axisNum(Math.max(...supplies))} kWh</text>
          <path className="chart__area chart__area--gunes" d={area} />
          <path className="chart__line" d={line} />
          {hasProjection && <path className="chart__line" d={projectionLine} style={{ strokeWidth: 1.5, strokeDasharray: '5 4' }} />}
          <line className="chart__guide" x1={x(h)} x2={x(h)} y1={T} y2={B} />
          <circle className="chart__dot" cx={x(h)} cy={yP(hp.price.mon)} r={6} />
        </svg>

      </div>
      <div className="legend"><span><i className="k-gok" />{hasProjection ? 'Zincir fiyatı (MON/kWh)' : 'Fiyat (MON/kWh)'}</span><span><i />Havuzdaki arz (kWh)</span></div>
      {hasProjection && <div className="legend"><span><i className="k-gok" style={{ height: 0, borderRadius: 0, borderTop: '1.5px dashed var(--chart-price, var(--gok-koyu))', background: 'none' }} />Öngörülen fiyat (MON/kWh)</span></div>}
    </div>
  );
}
