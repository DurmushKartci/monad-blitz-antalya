import type { Metadata } from 'next';
import { Suspense } from 'react';
import { GirisFormu } from '@/components/vitrin/GirisFormu';

export const metadata: Metadata = { title: 'Giriş yap', description: 'E-posta ve şifrenle Güneş Payı hesabına gir.' };

export default function Page() {
  return <Suspense fallback={null}><GirisFormu /></Suspense>;
}
