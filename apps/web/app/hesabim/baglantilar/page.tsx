import type { Metadata } from 'next';
import { BaglantilarSayfasi } from '@/components/hesap/Sayfalar';

export const metadata: Metadata = { title: 'Bağlantılarım' };

export default function Page() {
  return <BaglantilarSayfasi />;
}
