'use client';
import { useState } from 'react';
import type { BuyRule } from '@gunes-payi/shared';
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
import { CONNECTION_LABEL, kwhNum } from '@/lib/format';
import { AlimKurali, buyModeLabel } from './AlimKurali';
import { ButceKarti } from './ButceKarti';
import { dayLabel, slotSeries } from './util';
import { useItem } from './Detay';

export function BaglantiDetay({ id }: { id: string }) {
  const { item: conn, setItem, data, marketOf, marketName, error, loading, reload } = useItem('connection', id);
  const toast = useToast();
  const [busy, setBusy] = useState(false);

  if (loading && !conn) return <div className="container page-main" aria-busy="true"><Skeleton variant="title" style={{ width: 260 }} /><Skeleton style={{ width: '100%', height: 260 }} /></div>;
  if (error && !conn) return <div className="container page-main"><h1 className="h1">Bağlantı</h1><Banner tone="hata" title="Bağlantı yüklenemedi">{error}</Banner><div><Button onClick={() => void reload()}>Tekrar dene</Button></div></div>;
  if (!conn || !data) {
    return <div className="container page-main"><EmptyState title="Böyle bir bağlantı noktan yok" action={<Button href="/hesabim">Hesabıma dön</Button>}>Bu bağlantı hesabında bulunamadı.</EmptyState></div>;
  }

  const series = slotSeries(data.readings, 'consumption', [conn.id]);
  const market = marketOf(conn.marketId);

  async function save(rule: BuyRule) {
    setBusy(true);
    const res = await toast.runTx(() => api.connectionRule({ id, rule }), { done: 'Alım kuralın zincire yazıldı' });
    setBusy(false);
    if (res) setItem(res.connection);
  }

  return (
    <div className="container page-main">
      <nav className="breadcrumb" aria-label="Konum"><a className="link" href="/hesabim">Hesabım</a> / <span aria-current="page">{conn.name}</span></nav>
      <div className="page-head">
        <div><span className="label-mono">Bağlantı noktası · {CONNECTION_LABEL[conn.kind]}</span><h1 className="h1">{conn.name}</h1>
          <div className="row" style={{ marginTop: 'var(--s-2)' }}><Badge tone="bilgi">{marketName(conn.marketId)}</Badge><Badge tone={conn.approved ? 'basari' : 'uyari'}>{conn.approved ? 'Onaylı' : 'Onay bekliyor'}</Badge><Badge tone="uretim">{buyModeLabel(conn.rule.mode)}</Badge></div>
        </div>
      </div>
      <div className="dash-grid">
        <div className="dash-col">
          <Card as="section" aria-labelledby="tuketim-b">
            <CardHead id="tuketim-b" title="Bugünkü tüketim" hint={series.day ? `${series.isToday ? 'Bugün' : dayLabel(series.day)} · toplam ${kwhNum(series.totalWh)} kWh · 15 dakikalık dilimler` : 'kWh · 15 dakikalık dilimler'} />
            {series.data.length
              ? <BarChart data={series.data} highlight={series.isToday ? series.data.length - 1 : undefined} title={`${conn.name} tüketimi`} soft />
              : <EmptyState title="Veri yok">Bu bağlantı için henüz tüketim okuması gelmedi.</EmptyState>}
          </Card>
          <Card as="section" aria-labelledby="alim-b">
            <CardHead id="alim-b" title="Alım kuralı" hint={market?.name} />
            <AlimKurali key={JSON.stringify(conn.rule)} initial={conn.rule} market={market} busy={busy} onSubmit={save} />
          </Card>
        </div>
        <div className="dash-col">
          <ButceKarti connection={conn} onChange={setItem} />
          <StatCard label="Günlük hedef" value={conn.rule.mode === 'daily_target' ? kwhNum(conn.rule.dailyTargetWh) : '–'} unit={conn.rule.mode === 'daily_target' ? 'kWh' : undefined} sub={conn.rule.mode === 'daily_target' ? undefined : 'Günlük hedef modunda geçerli'} />
        </div>
      </div>
    </div>
  );
}
