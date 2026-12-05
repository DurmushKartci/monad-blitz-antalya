import type { Metadata } from 'next';
import { PagePlaceholder } from '@/components/PagePlaceholder';

export const metadata: Metadata = { title: 'Pazarlar' };

export default function Page() {
  return <PagePlaceholder title="Pazarlar" route="/pazarlar" />;
}
