import type { Metadata } from 'next';
import { PagePlaceholder } from '@/components/PagePlaceholder';

export const metadata: Metadata = { title: 'Panel ekle' };

export default function Page() {
  return <PagePlaceholder title="Panel ekle" route="/panel/yeni" />;
}
