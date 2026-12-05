import type { Metadata } from 'next';
import { KayitFormu } from '@/app/KayitFormu';
import { RegistrationRedirect } from './RegistrationRedirect';

export const metadata: Metadata = { title: 'Kayıt ol', description: 'Hesap oluştur; testnet cüzdanın kendiliğinden açılır.' };

export default function Page() {
  return <RegistrationRedirect><KayitFormu /></RegistrationRedirect>;
}
