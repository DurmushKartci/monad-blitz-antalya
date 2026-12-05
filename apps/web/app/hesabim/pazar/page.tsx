import type { Metadata } from 'next';
import { PazarSayfasiHesap } from '@/app/AccountLists';

export const metadata: Metadata = { title: 'Pazarım' };

export default async function Page() {
  return <PazarSayfasiHesap />;
}
