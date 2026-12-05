'use client';
import { createContext, useContext, type ReactNode } from 'react';
import { useAccount } from './useAccount';

type Ctx = ReturnType<typeof useAccount>;
const C = createContext<Ctx | null>(null);

/** Dashboard kabuğu hesabı tek kez yükler; sidebar ve alt sayfalar aynı veriyi paylaşır. */
export function HesapProvider({ children }: { children: ReactNode }) {
  const acc = useAccount();
  return <C.Provider value={acc}>{children}</C.Provider>;
}
export function useHesap(): Ctx {
  const v = useContext(C);
  if (!v) throw new Error('useHesap: HesapProvider dışında');
  return v;
}
