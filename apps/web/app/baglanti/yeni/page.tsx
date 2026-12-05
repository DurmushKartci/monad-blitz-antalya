import { requireAccount } from '@/lib/server-api';
import type { Metadata } from 'next';
import { BaglantiYeni } from '@/app/ConnectionCreateData';

export const metadata: Metadata = { title: 'Tüketim noktası ekle' };

export default async function Page() {
  await requireAccount('/baglanti/yeni');
  return <BaglantiYeni />;
}
