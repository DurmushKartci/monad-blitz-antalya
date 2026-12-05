import type { Metadata } from 'next';
import { PagePlaceholder } from '@/components/PagePlaceholder';

export const metadata: Metadata = { title: 'Bağlantı noktası ekle' };

export default function Page() {
  return <PagePlaceholder title="Bağlantı noktası ekle" route="/baglanti/yeni" />;
}
