import type { Metadata } from 'next';
import { PagePlaceholder } from '@/components/PagePlaceholder';

export const metadata: Metadata = { title: 'Kayıt ol' };

export default function Page() {
  return <PagePlaceholder title="Kayıt ol" route="/kayit" />;
}
