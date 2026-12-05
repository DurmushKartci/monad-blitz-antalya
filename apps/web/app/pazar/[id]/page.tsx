import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { PazarSayfasi } from '@/app/MarketData';
import { accountData, serverCall } from '@/lib/server-api';
import { ApiException } from '@/lib/transport';
import { KIND_LABEL } from '@/lib/format';
export const metadata: Metadata = { title: 'Pazar' };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  let initial;
  try { initial = await serverCall('market', { id }); }
  catch (e) { if (e instanceof ApiException && e.status === 404) notFound(); throw e; }
  const [history, account, clock] = await Promise.all([serverCall('priceHistory', { id, range: '24h' }), accountData(), serverCall('clock', {})]);
  return <div className="page-wrap"><nav aria-label="Konum"><ol className="breadcrumb"><li><Link href="/pazarlar">Pazarlar</Link></li><li aria-current="page">{initial.market.name}</li></ol></nav><div className="page-head"><div><h1 className="h1">{initial.market.name}</h1><span className="badge">{KIND_LABEL[initial.market.kind]}</span><p className="small muted">Yönetici {initial.market.manager.name} · {initial.panels.length} panel · {initial.connections.length} bağlantı noktası</p></div></div><PazarSayfasi key={id} id={id} initial={initial} history={history.points} initialAccount={account} initialClock={clock} /></div>;
}
