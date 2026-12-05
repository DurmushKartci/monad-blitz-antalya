'use client';
import { useId } from 'react';
import { kwhNum } from '@/lib/format';
import { dayLabel, type Series } from './util';

const W = 640, H = 180, L = 48, R = 628, T = 26, B = 148;

/** 24 saatlik, 96 dilimli (15 dk) çubuk grafik. Verisi olmayan dilim ince taban işareti; tek okuma ince bir çubuk. */
export function SlotChart({ series, title, soft, estimated = false }: { series: Series; title: string; soft?: boolean; estimated?: boolean }) {
  const uid = useId();
  const max = Math.max(...series.slots, 1);
  const bw = (R - L) / 96;
  const y = (wh: number) => B - (wh / max) * (B - T);
  const ticks = [0, 0.5, 1].map((k) => k * max);
  const note = estimated ? `Bugün ${series.count} tahmini dilim · ölçüm değildir` : `${series.isToday ? 'Bugün' : series.day ? dayLabel(series.day) : 'Bugün'} ${series.count === 0 ? 'henüz ölçüm yok' : series.isToday ? `henüz ${series.count} ölçüm` : `${series.count} ölçüm`}`;
  return (
    <div>
      <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-labelledby={`${uid}-t`}>
        <title id={`${uid}-t`}>{`${title}: ${note}, toplam ${kwhNum(series.totalWh)} kWh, 24 saatlik 15 dakikalık dilimler.`}</title>
        {ticks.map((v, k) => (
          <g key={k}><line className="chart__grid" x1={L} x2={R} y1={y(v)} y2={y(v)} /><text className="chart__axis" x={L - 8} y={y(v) + 4} textAnchor="end">{kwhNum(v)}</text></g>
        ))}
        <text className="chart__axis" x={L - 8} y={10} textAnchor="end">kWh</text>
        {series.slots.map((wh, i) => wh > 0
          ? <rect key={i} className={soft ? 'chart__bar chart__bar--soft' : 'chart__bar'} x={L + i * bw + bw * 0.1} width={bw * 0.8} y={y(wh)} height={B - y(wh)} rx={1.5} />
          : <rect key={i} className="chart__grid" x={L + i * bw + bw * 0.1} width={bw * 0.8} y={B - 1.5} height={1.5} style={{ fill: 'var(--gok-2)', stroke: 'none' }} />)}
        {[0, 3, 6, 9, 12, 15, 18, 21].map((h) => <text key={h} className="chart__axis" x={L + h * 4 * bw} y={168} textAnchor="middle">{String(h).padStart(2, '0')}:00</text>)}
      </svg>
      <p className="small muted" role="status">{note}.</p>
    </div>
  );
}
