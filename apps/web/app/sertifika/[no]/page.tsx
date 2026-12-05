import type { Metadata } from 'next';
import { SertifikaGorunum } from '@/components/hesap/SertifikaGorunum';

export const metadata: Metadata = { title: 'Sertifika' };

export default async function Page({ params }: { params: Promise<{ no: string }> }) {
  const { no } = await params;
  return <SertifikaGorunum no={decodeURIComponent(no)} />;
}
