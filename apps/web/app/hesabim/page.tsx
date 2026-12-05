import type { Metadata } from 'next';
import { PagePlaceholder } from '@/components/PagePlaceholder';

export const metadata: Metadata = { title: 'Hesabım' };

export default function Page() {
  return <PagePlaceholder title="Hesabım" route="/hesabim" />;
}
