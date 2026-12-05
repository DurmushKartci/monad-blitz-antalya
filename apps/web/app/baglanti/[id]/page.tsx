import type { Metadata } from 'next';
import { BaglantiDetay } from '@/app/BaglantiDetay';

export const metadata: Metadata = { title: 'Tüketim noktası' };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <BaglantiDetay id={id} />;
}
