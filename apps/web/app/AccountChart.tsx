'use client';
import { useState } from 'react';
import type { UserResponse } from '@gunes-payi/shared';
import { SlotChart } from '@/components/hesap/SlotChart';
import { dayLabel, slotSeries } from '@/components/hesap/util';
import { Segment } from '@/components/Segment';
import { LiveBadge } from './LiveStatus';
export function AccountChart({ data, role }: { data: UserResponse; role: 'new' | 'producer' | 'consumer' | 'both' }) {
  const [kind, setKind] = useState<'production' | 'consumption'>(role === 'consumer' ? 'consumption' : 'production');
  const series = slotSeries(data.readings, kind, (kind === 'production' ? data.panels : data.connections).map(p => p.id));
  const title = kind === 'production' ? 'Üretim' : 'Tüketim';
  return <section className="card"><div className="card__head card__head--stack"><div><h2 className="h3">{title} · 15 dakikalık dilimler</h2><p className="small muted">kWh · İstanbul saati{series.day && !series.isToday ? ` · son okuma günü ${dayLabel(series.day)}` : ''}</p></div>{role === 'both' ? <Segment label="Seri" value={kind} onChange={setKind} options={[{ value: 'production', label: 'Üretim' }, { value: 'consumption', label: 'Tüketim' }]} /> : <LiveBadge />}</div>{series.day ? <SlotChart series={series} title={title} soft={kind === 'consumption'} /> : <div className="chart-empty"><p className="body-strong">Bugün henüz {title.toLocaleLowerCase('tr-TR')} okuması yok</p><p className="small muted">Sayaç ilk okumayı gönderince grafik burada çizilir.</p></div>}</section>;
}
