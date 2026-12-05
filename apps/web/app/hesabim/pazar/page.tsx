import type { Metadata } from 'next';
import { PazarSayfasiHesap } from '@/components/hesap/Sayfalar';

export const metadata: Metadata = { title: 'Pazarım' };

export default function Page() {
  return <PazarSayfasiHesap />;
}
