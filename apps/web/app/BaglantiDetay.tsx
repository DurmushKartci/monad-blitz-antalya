import { SlotChart } from '@/components/hesap/SlotChart';
import { Badge } from '@/components/Badge';
import { Card, CardHead } from '@/components/Card';
import { EmptyState } from '@/components/EmptyState';
import { StatCard } from '@/components/StatCard';
import { CONNECTION_LABEL, kwhNum } from '@/lib/format';
import { buyModeLabel } from '@/lib/rule-labels';
import { dayLabel, slotSeries } from '@/components/hesap/util';
import { requireAccount } from '@/lib/server-api';
import { notFound } from 'next/navigation';
import { RuleEditor, BudgetEditor } from './AccountActions';

export async function BaglantiDetay({ id }: { id: string }) {
  const { data, markets } = await requireAccount(`/baglanti/${encodeURIComponent(id)}`);
  const conn = data.connections.find(x => x.id === id);
  if (!conn) notFound();
  const marketOf = (id: string) => markets.find(m => m.id === id);
  const marketName = (id: string) => marketOf(id)?.name ?? id;

  const series = slotSeries(data.readings, 'consumption', [conn.id]);
  const market = marketOf(conn.marketId);


  return (
    <div className="uyg-sayfa">
      <nav className="breadcrumb" aria-label="Konum"><a className="link" href="/hesabim/baglantilar">Tüketim noktalarım</a> / <span aria-current="page">{conn.name}</span></nav>
      <div className="page-head">
        <div><span className="label-mono">Tüketim noktası · {CONNECTION_LABEL[conn.kind]}</span><h1 className="h1">{conn.name}</h1>
          <div className="row" style={{ marginTop: 'var(--s-2)' }}><Badge tone="bilgi">{marketName(conn.marketId)}</Badge><Badge tone={conn.approved ? 'basari' : 'uyari'}>{conn.approved ? 'Onaylı' : 'Onay bekliyor'}</Badge><Badge tone="uretim">{buyModeLabel(conn.rule.mode)}</Badge></div>
        </div>
      </div>
      <div className="dash-grid">
        <div className="dash-col">
          <Card as="section" aria-labelledby="tuketim-b">
            <CardHead id="tuketim-b" title="Bugünkü tüketim" hint={series.day ? `${series.isToday ? 'Bugün' : dayLabel(series.day)} · toplam ${kwhNum(series.totalWh)} kWh · 15 dakikalık dilimler` : 'kWh · 15 dakikalık dilimler'} />
            {series.data.length
              ? <SlotChart series={series} title={`${conn.name} tüketimi`} soft />
              : <EmptyState title="Veri yok">Bu tüketim noktası için henüz tüketim okuması gelmedi.</EmptyState>}
          </Card>
          <Card as="section" aria-labelledby="alim-b">
            <CardHead id="alim-b" title="Alım kuralı" hint={market?.name} />
            <RuleEditor connection={conn} market={market} />
          </Card>
        </div>
        <div className="dash-col">
          <BudgetEditor connection={conn} />
          <StatCard label="Günlük hedef" value={conn.rule.mode === 'daily_target' ? kwhNum(conn.rule.dailyTargetWh) : '–'} unit={conn.rule.mode === 'daily_target' ? 'kWh' : undefined} sub={conn.rule.mode === 'daily_target' ? undefined : 'Günlük hedef modunda geçerli'} />
        </div>
      </div>
    </div>
  );
}
