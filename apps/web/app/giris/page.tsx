import type { Metadata } from 'next';
import { PagePlaceholder } from '@/components/PagePlaceholder';

export const metadata: Metadata = { title: 'Giriş yap' };

export default function Page() {
  return <PagePlaceholder title="Giriş yap" route="/giris" />;
}
