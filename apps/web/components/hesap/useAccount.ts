'use client';
import { useCallback, useEffect, useState } from 'react';
import type { Market, UserResponse } from '@gunes-payi/shared';
import { api, errorMessage } from '@/lib/api';
import { useSession } from '@/lib/session';
import { useRouter } from 'next/navigation';

/** Girişli kullanıcının hesabı + pazar adları. Girişsizse /giris'e yönlendirir. */
export function useAccount() {
  const { user, ready } = useSession();
  const router = useRouter();
  const [data, setData] = useState<UserResponse | null>(null);
  const [markets, setMarkets] = useState<Market[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const uid = user?.id;

  const load = useCallback(async () => {
    if (!uid) return;
    setLoading(true); setError(null);
    try {
      const [acc, mk] = await Promise.all([api.user(uid), api.markets().catch(() => null)]);
      setData(acc); setMarkets(mk?.markets ?? []);
    } catch (e) { setError(errorMessage(e)); } finally { setLoading(false); }
  }, [uid]);

  useEffect(() => { if (ready && !user) router.replace('/giris'); }, [ready, user, router]);
  useEffect(() => { void load(); }, [load]);

  const marketOf = (id: string) => markets.find((m) => m.id === id);
  const marketName = (id: string) => marketOf(id)?.name ?? id;
  return { user, ready, data, setData, markets, marketOf, marketName, error, loading: loading || !ready, reload: load };
}
