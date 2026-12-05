import type { Metadata } from 'next';
import { AyarlarSayfasi } from '@/app/AccountLists';

export const metadata: Metadata = { title: 'Ayarlar' };

export default async function Page() {
  return <AyarlarSayfasi />;
}
