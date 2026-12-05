import type { Metadata } from 'next';
import { Suspense } from 'react';
import { PazarlarSayfasi } from '@/components/vitrin/PazarlarSayfasi';

export const metadata: Metadata = { title: 'Pazarlar', description: 'Pazarları ara, türe göre filtrele; girişliyken panel, bağlantı, sertifika ve işlemlerinde ara.' };

export default function Page() {
  return <Suspense fallback={null}><PazarlarSayfasi /></Suspense>;
}
