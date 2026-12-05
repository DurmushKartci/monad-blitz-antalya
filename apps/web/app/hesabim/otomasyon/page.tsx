import type { Metadata } from 'next';
import { OtomasyonSayfasi } from '@/app/AccountLists';

export const metadata: Metadata = { title: 'Otomasyon' };

export default async function Page() {
  return <OtomasyonSayfasi />;
}
