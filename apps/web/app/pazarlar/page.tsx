import type { Metadata } from 'next';
import { Suspense } from 'react';
import { marketData, accountData, serverCall } from '@/lib/server-api';
import { PazarlarSayfasi } from '../MarketsSearch';
export const metadata: Metadata = { title: 'Pazarlar', description: 'Pazarları ara, türe göre filtrele.' };
export default async function Page() {
  const [{ markets }, account] = await Promise.all([marketData(), accountData()]);
  const details = await Promise.all(markets.map(m => serverCall('market', { id: m.id })));
  return <div className="page-wrap"><div className="page-head"><div><span className="label-mono">Keşfet</span><h1 className="h1">Pazarlar</h1></div></div><Suspense fallback={null}><PazarlarSayfasi initialMarkets={markets} initialAccount={account} initialDetails={Object.fromEntries(details.map(d => [d.market.id, d]))} /></Suspense></div>;
}
