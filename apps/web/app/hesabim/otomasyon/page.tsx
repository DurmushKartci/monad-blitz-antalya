import type { Metadata } from 'next';
import { OtomasyonSayfasi } from '@/components/hesap/Sayfalar';

export const metadata: Metadata = { title: 'Otomasyon' };

export default function Page() {
  return <OtomasyonSayfasi />;
}
