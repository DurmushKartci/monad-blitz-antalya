'use client';
import { useEffect, type ReactNode } from 'react';
import { IS_MOCK } from '@/lib/api';
import { useSession } from '@/lib/session';

/** Gerçek kayıt başarılı olduğunda mevcut form görünümünü değiştirmeden hesaba geç. */
export function RegistrationRedirect({ children }: { children: ReactNode }) {
  const { session, ready } = useSession();
  useEffect(() => {
    if (!IS_MOCK && ready && session) window.location.assign('/hesabim');
  }, [ready, session]);
  return children;
}
