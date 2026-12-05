'use client';
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import type { Market, UserResponse } from '@gunes-payi/shared';
import { api, errorMessage } from './api';
import { useSession } from './session';
export function useAccountState(initial: UserResponse | null, initialMarkets: Market[]) {
  const { user, ready } = useSession();
  const [data, setData] = useState(initial);
  const [markets, setMarkets] = useState(initialMarkets);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  useEffect(() => { setData(initial); setMarkets(initialMarkets); }, [initial, initialMarkets]);
  const uid = user?.id;
  const reload = useCallback(async () => {
    if (!uid) return;
    setLoading(true);
    try { const [acc, mk] = await Promise.all([api.user(uid), api.markets()]); setData(acc); setMarkets(mk.markets); setError(null); }
    catch (e) { setError(errorMessage(e)); } finally { setLoading(false); }
  }, [uid]);
  const marketOf = (id: string) => markets.find(m => m.id === id);
  return { user, ready, data, setData, markets, marketOf, marketName: (id: string) => marketOf(id)?.name ?? id, error, loading, reload };
}
const Context = createContext<ReturnType<typeof useAccountState> | null>(null);
export function AccountProvider({ children, data, markets }: { children: ReactNode; data: UserResponse | null; markets: Market[] }) {
  const account = useAccountState(data, markets);
  return <Context.Provider value={account}>{children}</Context.Provider>;
}
export function useHesap() { const v = useContext(Context); if (!v) throw new Error('Hesap sağlayıcısı eksik'); return v; }
