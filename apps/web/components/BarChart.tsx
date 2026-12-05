'use client';
import { useId } from 'react';
import { kwhNum } from '@/lib/format';

export interface BarDatum { label: string; wh: number }

const W = 640, H = 240, L = 48, R = 628, T = 16, B = 206;

/**
 * Çubuk grafik (15 dk üretim/tüketim). data: {label, wh}[]; highlight verilen indeks koyu çizilir ("şimdi").
 * Sıfır değerli çubuk çizilmez. aria özeti toplamı söyler.
 */
export function BarChart({ data, highlight, title = 'Bugünkü üretim', soft }: { data: BarDatum[]; highlight?: number; title?: string; soft?: boolean }) {
  const uid = useId();
  if (!data.length) return null;
  const max = Math.max(...data.map((d) => d.wh), 1);
  const total = data.reduce((a, d) => a + d.wh, 0);
  const bw = (R - L) / data.length;
  const y = (wh: number) => B - (wh / max) * (B - T);
  const step = Math.max(1, Math.round(data.length / 6));
  const ticks = [0, 0.5, 1].map((k) => k * max);
  return (
    <div>
      <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-labelledby={`${uid}-t`}>
        <title id={`${uid}-t`}>{`${title}: toplam ${kwhNum(total)} kWh, en yüksek dilim ${kwhNum(max)} kWh.`}</title>
        {ticks.map((v, k) => (
          <g key={k}><line className="chart__grid" x1={L} x2={R} y1={y(v)} y2={y(v)} /><text className="chart__axis" x={L - 8} y={y(v) + 4} textAnchor="end">{kwhNum(v)}</text></g>
        ))}
        <text className="chart__axis" x={4} y={10}>kWh</text>
        {data.map((d, i) => d.wh > 0 && (
          <rect key={i} className={i === highlight ? 'chart__bar chart__bar--now' : soft ? 'chart__bar chart__bar--soft' : 'chart__bar'}
            x={L + i * bw + bw * 0.12} width={Math.max(1, bw * 0.76)} y={y(d.wh)} height={B - y(d.wh)} rx={Math.min(4, bw * 0.3)} />
        ))}
        {data.map((d, i) => i % step === 0 && <text key={i} className="chart__axis" x={L + i * bw + bw / 2} y={228} textAnchor="middle">{d.label}</text>)}
      </svg>
    </div>
  );
}
