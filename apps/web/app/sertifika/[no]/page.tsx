import type { Metadata } from 'next';
import { PagePlaceholder } from '@/components/PagePlaceholder';

export const metadata: Metadata = { title: 'Sertifika' };

export default async function Page({ params }: { params: Promise<{ no: string }> }) {
  const { no } = await params;
  return <PagePlaceholder title="Sertifika" route={`/sertifika/${no}`} />;
}
