import { requireAccount } from '@/lib/server-api';
import type { Metadata } from 'next';
import { PanelYeni } from '@/components/hesap/PanelYeni';

export const metadata: Metadata = { title: 'Panel ekle' };

export default async function Page() {
  await requireAccount('/panel/yeni');
  return <PanelYeni />;
}
