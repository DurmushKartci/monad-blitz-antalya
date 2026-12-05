import type { Metadata } from 'next';
import { BaglantiYeni } from '@/app/ConnectionCreateData';

export const metadata: Metadata = { title: 'Bağlantı ekle' };

export default function Page() {
  return <BaglantiYeni />;
}
