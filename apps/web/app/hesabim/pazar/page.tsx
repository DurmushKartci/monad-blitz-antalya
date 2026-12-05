import type { Metadata } from 'next';
import { PazarSayfasiHesap } from '@/app/AccountMarketData';

export const metadata: Metadata = { title: 'Pazarım' };

export default function Page() {
  return <PazarSayfasiHesap />;
}
