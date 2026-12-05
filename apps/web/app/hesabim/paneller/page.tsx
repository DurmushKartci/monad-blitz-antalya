import type { Metadata } from 'next';
import { PanellerSayfasi } from '@/components/hesap/Sayfalar';

export const metadata: Metadata = { title: 'Panellerim' };

export default function Page() {
  return <PanellerSayfasi />;
}
