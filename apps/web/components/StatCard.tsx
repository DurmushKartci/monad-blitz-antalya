import type { ReactNode } from 'react';
import { Card } from './Card';
import { Skeleton } from './Skeleton';

export interface StatCardProps {
  label: string;
  /** Hazır biçimli değer (örn. "12,40") */
  value: ReactNode;
  unit?: string;
  /** Altta küçük açıklama (örn. "≈ 0,05 ₺") */
  sub?: ReactNode;
  /** KPI sağ üst köşesi: rozet ya da canlı göstergesi */
  aside?: ReactNode;
  /** Yukarı/aşağı değişim etiketi */
  delta?: { text: string; down?: boolean };
  /** data: lacivert balance kartı (sarı rakam) */
  tone?: 'light' | 'data';
  loading?: boolean;
  /** Değer yoksa "–" ve sub gösterilir */
  empty?: boolean;
}

/** KPI / sayı kartı. light = .kpi, data = .card--data .balance. */
export function StatCard({ label, value, unit, sub, aside, delta, tone = 'light', loading, empty }: StatCardProps) {
  if (loading) {
    return (
      <Card className="kpi" aria-busy="true">
        <Skeleton style={{ width: '50%', height: 12 }} /><Skeleton className="skeleton--num" /><Skeleton style={{ width: '60%', height: 12 }} />
      </Card>
    );
  }
  const val = empty ? '–' : value;
  if (tone === 'data') {
    return (
      <Card variant="data" className="kpi">
        <div className="kpi__top"><span className="label-mono">{label}</span>{aside}</div>
        <p className="balance">{val}{unit && <span className="unit">{unit}</span>}</p>
        {sub && <span className="small">{sub}</span>}
      </Card>
    );
  }
  return (
    <Card className="kpi">
      <div className="kpi__top"><span className="label-mono">{label}</span>{aside}</div>
      <p className={`kpi__value${empty ? ' muted' : ''}`}>{val}{unit && <span className="unit">{unit}</span>}</p>
      {delta && <span className={`kpi__delta${delta.down ? ' kpi__delta--down' : ''}`}>{delta.text}</span>}
      {sub && <span className="small muted">{sub}</span>}
    </Card>
  );
}
