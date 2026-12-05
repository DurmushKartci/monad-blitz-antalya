import type { Metadata } from 'next';
import { SertifikalarSayfasi } from '@/components/hesap/Sayfalar';

export const metadata: Metadata = { title: 'Sertifikalarım' };

export default function Page() {
  return <SertifikalarSayfasi />;
}
