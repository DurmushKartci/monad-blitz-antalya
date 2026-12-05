import type { Metadata } from 'next';
import { BaglantiYeni } from '@/components/hesap/BaglantiYeni';

export const metadata: Metadata = { title: 'Bağlantı ekle' };

export default function Page() {
  return <BaglantiYeni />;
}
