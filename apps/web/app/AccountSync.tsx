'use client';
import { useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { useLive } from '@/lib/live';

/** Server refresh updates the body and shared account together, at most once per five seconds. */
export function AccountSync() {
  const router = useRouter();
  const { event } = useLive();
  const last = useRef(0);
  useEffect(() => {
    if (!event || event.type === 'demoStopped') return;
    const now = Date.now();
    if (now - last.current < 5000) return;
    last.current = now;
    router.refresh();
  }, [event, router]);
  return null;
}
