import type { Metadata } from 'next';
import { PanelYeni } from '@/components/hesap/PanelYeni';

export const metadata: Metadata = { title: 'Panel ekle' };

export default function Page() {
  return <PanelYeni />;
}
