'use client';
import { useSyncExternalStore } from 'react';
import type { User } from '@gunes-payi/shared';

/** Oturum (demo): JWT ve kullanıcı localStorage'da. Mock modunda token "mock:<kullanıcı>" olur. */
export interface Session { token: string; user: User; expiresAt?: number }

/** Mock modundaki dört örnek hesap (packages/shared/mocks/user.*.json). */
export const EXAMPLE_ACCOUNTS = [
  { id: 'ayse', name: 'Ayşe', desc: 'Üretici (2 panel)' },
  { id: 'mehmet', name: 'Mehmet', desc: 'Tüketici' },
  { id: 'elif', name: 'Elif', desc: 'Üretici ve tüketici' },
  { id: 'can', name: 'Can', desc: 'İki pazarda' },
] as const;
export type ExampleId = (typeof EXAMPLE_ACCOUNTS)[number]['id'];

const KEY = 'gp.session';
const listeners = new Set<() => void>();
let cache: { raw: string | null; value: Session | null } = { raw: null, value: null };

function read(): Session | null {
  if (typeof window === 'undefined') return null;
  const raw = window.localStorage.getItem(KEY);
  if (raw === cache.raw) return cache.value;
  let value: Session | null = null;
  try { value = raw ? (JSON.parse(raw) as Session) : null; } catch { value = null; }
  cache = { raw, value };
  return value;
}
function emit() { listeners.forEach((l) => l()); }
function subscribe(cb: () => void) {
  listeners.add(cb);
  const onStorage = (e: StorageEvent) => { if (e.key === KEY) cb(); };
  window.addEventListener('storage', onStorage);
  return () => { listeners.delete(cb); window.removeEventListener('storage', onStorage); };
}

export const getSession = (): Session | null => read();
export const getToken = (): string | null => read()?.token ?? null;
export function setSession(s: Session) { window.localStorage.setItem(KEY, JSON.stringify(s)); emit(); }
export function clearSession() { window.localStorage.removeItem(KEY); emit(); }

/**
 * Oturum hook'u. `ready` istemcide localStorage okunduktan sonra true olur (hidrasyon uyuşmazlığı olmasın diye
 * ilk boyamada session null, ready false). Sayfalar `ready && !session` ise /giris'e yönlendirir.
 */
export function useSession(): { session: Session | null; user: User | null; ready: boolean; signOut: () => void } {
  const session = useSyncExternalStore(subscribe, read, () => null);
  const ready = useSyncExternalStore(() => () => {}, () => true, () => false);
  return { session, user: session?.user ?? null, ready, signOut: clearSession };
}
