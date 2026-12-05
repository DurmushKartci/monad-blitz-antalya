import type { Metadata } from 'next';
import { SertifikalarSayfasi } from '@/app/AccountLists';

export const metadata: Metadata = { title: 'Sertifikalarım' };

export default async function Page() {
  return <SertifikalarSayfasi />;
}
