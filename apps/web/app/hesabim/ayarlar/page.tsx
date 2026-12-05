import type { Metadata } from 'next';
import { AyarlarSayfasi } from '@/components/hesap/Sayfalar';

export const metadata: Metadata = { title: 'Ayarlar' };

export default function Page() {
  return <AyarlarSayfasi />;
}
