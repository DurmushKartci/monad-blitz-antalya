'use client';
import { useEffect, useRef } from 'react';
import { useHesap } from '@/components/hesap/HesapContext';
import { useLive } from '@/lib/live';

/** Refresh the shared account after activity, and pending readings at most every three seconds. */
export function AccountSync() {
  const { event } = useLive();
  const { reload } = useHesap();
  const last = useRef(0);
  useEffect(() => {
    if (!event || event.type === 'demoStopped') return;
    const now = Date.now();
    if (event.type === 'tick' && now - last.current < 3000) return;
    last.current = now;
    void reload();
  }, [event, reload]);
  return null;
}
