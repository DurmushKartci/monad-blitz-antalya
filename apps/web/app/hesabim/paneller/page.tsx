import type { Metadata } from 'next';
import { PanellerSayfasi } from '@/app/AccountLists';

export const metadata: Metadata = { title: 'Panellerim' };

export default async function Page() {
  return <PanellerSayfasi />;
}
