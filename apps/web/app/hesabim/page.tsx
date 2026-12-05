import type { Metadata } from 'next';
import { GenelBakis } from '@/app/AccountData';

export const metadata: Metadata = { title: 'Genel bakış' };

export default async function Page() {
  return <GenelBakis />;
}
