import type { Metadata } from 'next';
import { PazarSayfasi } from '@/app/MarketData';

export const metadata: Metadata = { title: 'Pazar', description: 'Pazarın anlık fiyatı, 24 saatlik fiyat ve arz grafiği, canlı işlem akışı ve Hemen al.' };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <PazarSayfasi key={id} id={decodeURIComponent(id)} />;
}
