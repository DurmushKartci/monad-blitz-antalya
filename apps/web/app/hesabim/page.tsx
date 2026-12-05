import type { Metadata } from 'next';
import { GenelBakis } from '@/components/hesap/HesapView';

export const metadata: Metadata = { title: 'Genel bakış' };

export default function Page() {
  return <GenelBakis />;
}
