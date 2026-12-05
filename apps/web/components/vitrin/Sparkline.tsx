import type { PoolSnapshot } from '@gunes-payi/shared';
import { priceNum } from '@/lib/format';

/** Gün içi fiyat çizgisi (PoolSnapshot[]); erişilebilir özetli küçük SVG. */
export function Sparkline({ points, label = 'Gün içi fiyat' }: { points: PoolSnapshot[]; label?: string }) {
  if (points.length < 2) return null;
  const v = points.map((p) => p.price.mon);
  const lo = Math.min(...v), hi = Math.max(...v), span = hi - lo || 1;
  const x = (i: number) => 3 + (i / (v.length - 1)) * 114;
  const y = (n: number) => 30 - ((n - lo) / span) * 24;
  const d = v.map((n, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(n).toFixed(1)}`).join(' ');
  return (
    <svg className="spark spark--gunes" viewBox="0 0 120 36" preserveAspectRatio="none" role="img" aria-label={`${label}: ${priceNum(lo)} ile ${priceNum(hi)} MON/kWh arasında`}>
      <path d={d} /><circle cx={x(v.length - 1)} cy={y(v[v.length - 1])} r="3.5" />
    </svg>
  );
}
