import { SlotChart } from '@/components/hesap/SlotChart';
import { Badge } from '@/components/Badge';
import { Card, CardHead } from '@/components/Card';
import { EmptyState } from '@/components/EmptyState';
import { StatCard } from '@/components/StatCard';
import { kwhNum } from '@/lib/format';
import { sellRuleSummary } from '@/lib/rule-labels';
import { dayLabel, slotSeries } from '@/components/hesap/util';
import { requireAccount } from '@/lib/server-api';
import { notFound } from 'next/navigation';
import { RuleEditor, BudgetEditor } from './AccountActions';
import s from '@/components/hesap/hesap.module.css';

export async function PanelDetay({ id }: { id: string }) {
  const { data, markets } = await requireAccount(`/panel/${encodeURIComponent(id)}`);
  const panel = data.panels.find(x => x.id === id);
  if (!panel) notFound();
  const marketOf = (id: string) => markets.find(m => m.id === id);
  const marketName = (id: string) => marketOf(id)?.name ?? id;

  const series = slotSeries(data.readings, 'production', [panel.id]);
  const market = marketOf(panel.marketId);


  return (
    <div className="uyg-sayfa">
      <nav className="breadcrumb" aria-label="Konum"><a className="link" href="/hesabim/paneller">Panellerim</a> / <span aria-current="page">{panel.name}</span></nav>
      <div className="page-head">
        <div><span className="label-mono">Panel</span><h1 className="h1">{panel.name}</h1>
          <div className="row" style={{ marginTop: 'var(--s-2)' }}><Badge tone="bilgi">{marketName(panel.marketId)}</Badge><Badge tone={panel.approved ? 'basari' : 'uyari'}>{panel.approved ? 'Onaylı' : 'Onay bekliyor'}</Badge><Badge tone="uretim">{sellRuleSummary(panel.rule)}</Badge></div>
        </div>
      </div>
      <div className="kpi-grid">
        <StatCard label="Kapasite" value={panel.capacityKwp.toLocaleString('tr-TR')} unit="kWp" />
        <StatCard label={series.isToday ? 'Bugün üretilen' : 'Son üretim günü'} value={kwhNum(series.totalWh)} unit="kWh" empty={!series.day} sub={series.day && !series.isToday ? dayLabel(series.day) : undefined} />
        <StatCard label="Pazar" value={<span className="h3">{marketName(panel.marketId)}</span>} />
      </div>
      <div className="dash-grid">
        <Card as="section" aria-labelledby="uretim-b">
          <CardHead id="uretim-b" title="Bugünkü üretim" hint="kWh · 15 dakikalık dilimler · İstanbul saati" />
          {series.data.length
            ? <SlotChart series={series} title={`${panel.name} üretimi`} />
            : <EmptyState title="Veri yok">Bu panel için henüz üretim okuması gelmedi.</EmptyState>}
        </Card>
        <Card as="section" aria-labelledby="satis-b">
          <CardHead id="satis-b" title="Satış kuralı" hint={market ? market.name : undefined} />
          <RuleEditor panel={panel} market={market} />
        </Card>
      </div>
      <p className={`small muted ${s.addr}`}>Sayaç adresi: <span className={`mono ${s.plain}`}>{panel.meterAddress}</span></p>
    </div>
  );
}
