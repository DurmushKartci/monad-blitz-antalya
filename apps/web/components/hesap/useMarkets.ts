'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import type { Market } from '@gunes-payi/shared';
import { api, errorMessage } from '@/lib/api';
import { useSession } from '@/lib/session';

/** Ekleme sayfaları için: giriş koruması + pazar listesi. */
export function useMarkets() {
  const { user, ready } = useSession();
  const router = useRouter();
  const [markets, setMarkets] = useState<Market[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [n, setN] = useState(0);
  useEffect(() => { if (ready && !user) router.replace('/giris'); }, [ready, user, router]);
  useEffect(() => {
    let live = true;
    setLoading(true); setError(null);
    api.markets().then((r) => live && setMarkets(r.markets)).catch((e) => live && setError(errorMessage(e))).finally(() => live && setLoading(false));
    return () => { live = false; };
  }, [n]);
  return { user, ready, markets, error, loading: loading || !ready, retry: () => setN((x) => x + 1) };
}
