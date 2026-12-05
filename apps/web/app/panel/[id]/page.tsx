import type { Metadata } from 'next';
import { Badge } from '@/components/Badge';
import { Card, CardHead } from '@/components/Card';
import { StatCard } from '@/components/StatCard';
import { sellRuleSummary } from '@/lib/rule-labels';
import { requireAccount } from '@/lib/server-api';
import { notFound } from 'next/navigation';
import { RuleEditor } from '@/app/AccountActions';
import { PanelProduction } from '@/components/hesap/PanelProduction';
import s from '@/components/hesap/hesap.module.css';

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { data, markets } = await requireAccount(`/panel/${encodeURIComponent(id)}`);
  const panel = data.panels.find(x => x.id === id);
  if (!panel) notFound();
  const marketOf = (id: string) => markets.find(m => m.id === id);
  const marketName = (id: string) => marketOf(id)?.name ?? id;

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
        <PanelProduction panel={panel} readings={data.readings} stat />
        <StatCard label="Pazar" value={<span className="h3">{marketName(panel.marketId)}</span>} />
      </div>
      <div className="dash-grid">
        <Card as="section" aria-labelledby="uretim-b">
          <PanelProduction panel={panel} readings={data.readings} />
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

export const metadata: Metadata = { title: 'Panel' };
