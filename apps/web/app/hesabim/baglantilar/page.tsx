import type { Metadata } from 'next';
import { BaglantilarSayfasi } from '@/app/AccountLists';

export const metadata: Metadata = { title: 'Tüketim noktalarım' };

export default async function Page() {
  return <BaglantilarSayfasi />;
}
