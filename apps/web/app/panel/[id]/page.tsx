import type { Metadata } from 'next';
import { PanelDetay } from '@/components/hesap/PanelDetay';

export const metadata: Metadata = { title: 'Panel' };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <PanelDetay id={decodeURIComponent(id)} />;
}
