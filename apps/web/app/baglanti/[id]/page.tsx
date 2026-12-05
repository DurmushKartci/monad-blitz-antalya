import type { Metadata } from 'next';
import { BaglantiDetay } from '@/components/hesap/BaglantiDetay';

export const metadata: Metadata = { title: 'Bağlantı' };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <BaglantiDetay id={decodeURIComponent(id)} />;
}
