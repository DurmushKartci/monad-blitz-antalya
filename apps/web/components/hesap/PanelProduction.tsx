'use client';
import { useEffect, useState } from 'react';
import type { Panel, Reading } from '@gunes-payi/shared';
import { useLive } from '@/lib/live';
import { estimatedProduction } from '@/lib/estimated-production';
import { kwhNum } from '@/lib/format';
import { Badge } from '../Badge';
import { CardHead } from '../Card';
import { StatCard } from '../StatCard';
import { SlotChart } from './SlotChart';
import { dayLabel, slotSeries } from './util';

export function PanelProduction({ panel, readings, stat = false }: { panel: Panel; readings: Reading[]; stat?: boolean }) {
  const { clock, event } = useLive();
  const [received, setReceived] = useState<Reading[]>([]);
  useEffect(() => {
    if (event?.type === 'production' && event.data.sourceId === panel.id) {
      const reading = event.data;
      setReceived(old => old.some(r => r.id === reading.id) ? old : [...old, reading]);
    }
  }, [event, panel.id]);
  const actual = slotSeries([...readings, ...received.filter(r => !readings.some(x => x.id === r.id))], 'production', [panel.id]);
  const estimated = !actual.day;
  const series = estimated && clock ? estimatedProduction(panel.capacityKwp, clock.demoTime) : actual;
  if (stat) return <StatCard label={estimated ? 'Son üretim günü' : series.isToday ? 'Bugün üretilen' : 'Son üretim günü'} value={`${estimated ? '≈ ' : ''}${kwhNum(series.totalWh)}`} unit="kWh" empty={!series.day} sub={estimated ? 'Tahmini · bugün' : series.day && !series.isToday ? dayLabel(series.day) : undefined} />;
  return <>
    <CardHead id="uretim-b" title={<>Bugünkü üretim {estimated && <Badge tone="uretim">Tahmini</Badge>}</>} hint="kWh · 15 dakikalık dilimler · İstanbul saati" />
    <SlotChart estimated={estimated} series={series} title={`${panel.name} ${estimated ? 'tahmini üretimi (ölçüm değildir)' : 'üretimi'}`} />
  </>;
}
