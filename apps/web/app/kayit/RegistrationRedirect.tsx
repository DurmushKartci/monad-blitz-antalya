'use client';
import { useEffect, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { IS_MOCK } from '@/lib/api';
import { useSession } from '@/lib/session';

/** Gerçek kayıt başarılı olduğunda mevcut form görünümünü değiştirmeden hesaba geç. */
export function RegistrationRedirect({ children }: { children: ReactNode }) {
  const { session, ready } = useSession();
  const router = useRouter();
  useEffect(() => {
    if (!IS_MOCK && ready && session) router.replace('/hesabim');
  }, [ready, session, router]);
  return children;
}
