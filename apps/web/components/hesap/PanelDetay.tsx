'use client';
import { useState } from 'react';
import type { SellRule } from '@gunes-payi/shared';
import { api } from '@/lib/api';
import { BarChart } from '../BarChart';
import { Badge } from '../Badge';
import { Banner } from '../Banner';
import { Button } from '../Button';
import { Card, CardHead } from '../Card';
import { EmptyState } from '../EmptyState';
import { Skeleton } from '../Skeleton';
import { StatCard } from '../StatCard';
import { useToast } from '../Toast';
import { kwhNum } from '@/lib/format';
import { SatisKurali, sellRuleSummary } from './SatisKurali';
import { dayLabel, slotSeries } from './util';
import { useItem } from './Detay';
import s from './hesap.module.css';

export function PanelDetay({ id }: { id: string }) {
  const { item: panel, setItem, data, marketOf, marketName, error, loading, reload } = useItem('panel', id);
  const toast = useToast();
  const [busy, setBusy] = useState(false);

  if (loading && !panel) return <div className="container page-main" aria-busy="true"><Skeleton variant="title" style={{ width: 260 }} /><Skeleton style={{ width: '100%', height: 260 }} /></div>;
  if (error && !panel) return <div className="container page-main"><h1 className="h1">Panel</h1><Banner tone="hata" title="Panel yüklenemedi">{error}</Banner><div><Button onClick={() => void reload()}>Tekrar dene</Button></div></div>;
  if (!panel || !data) {
    return <div className="container page-main"><EmptyState title="Böyle bir panelin yok" action={<Button href="/hesabim">Hesabıma dön</Button>}>Bu panel hesabında bulunamadı.</EmptyState></div>;
  }

  const series = slotSeries(data.readings, 'production', [panel.id]);
  const market = marketOf(panel.marketId);

  async function save(rule: SellRule) {
    setBusy(true);
    const res = await toast.runTx(() => api.panelRule({ id, rule }), { done: 'Satış kuralın zincire yazıldı' });
    setBusy(false);
    if (res) setItem(res.panel);
  }

  return (
    <div className="container page-main">
      <nav className="breadcrumb" aria-label="Konum"><a className="link" href="/hesabim">Hesabım</a> / <span aria-current="page">{panel.name}</span></nav>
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
            ? <BarChart data={series.data} highlight={series.isToday ? series.data.length - 1 : undefined} title={`${panel.name} üretimi`} />
            : <EmptyState title="Veri yok">Bu panel için henüz üretim okuması gelmedi.</EmptyState>}
        </Card>
        <Card as="section" aria-labelledby="satis-b">
          <CardHead id="satis-b" title="Satış kuralı" hint={market ? market.name : undefined} />
          <SatisKurali key={JSON.stringify(panel.rule)} initial={panel.rule} market={market} busy={busy} onSubmit={save} />
        </Card>
      </div>
      <p className={`small muted ${s.addr}`}>Sayaç adresi: <span className={`mono ${s.plain}`}>{panel.meterAddress}</span></p>
    </div>
  );
}
