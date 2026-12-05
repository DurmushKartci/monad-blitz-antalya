import type { Metadata } from 'next';
import { KayitFormu } from '@/components/vitrin/KayitFormu';

export const metadata: Metadata = { title: 'Kayıt ol', description: 'Hesap oluştur; testnet cüzdanın kendiliğinden açılır.' };

export default function Page() {
  return <KayitFormu />;
}
