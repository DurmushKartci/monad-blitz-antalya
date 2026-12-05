import type { Metadata } from 'next';
import { HesapView } from '@/components/hesap/HesapView';

export const metadata: Metadata = { title: 'Hesabım' };

export default function Page() {
  return <HesapView />;
}
