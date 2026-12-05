'use client';
import { useEffect, useSyncExternalStore } from 'react';
import { usePathname } from 'next/navigation';
import type { User, LoginRequest, RegisterRequest, LoginResponse } from '@gunes-payi/shared';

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

const REAL_MODE = !!process.env.NEXT_PUBLIC_API_URL?.trim();
let memoryOnly = false;
let validatedToken: string | null = null;
let validation: { token: string; promise: Promise<Session | null> } | null = null;

export const isProtectedPath = (path: string): boolean => /^\/(hesabim|panel|baglanti)(\/|$)/.test(path);
export function redirectToSignIn(): void {
  if (typeof window === 'undefined' || !isProtectedPath(window.location.pathname)) return;
  const next = window.location.pathname + window.location.search + window.location.hash;
  window.location.replace(`/giris?next=${encodeURIComponent(next)}`);
}

function read(): Session | null {
  if (typeof window === 'undefined') return null;
  let raw = cache.raw;
  if (!memoryOnly) {
    try { raw = window.localStorage.getItem(KEY); } catch { memoryOnly = true; }
  }
  if (raw !== cache.raw) {
    let value: Session | null = null;
    try {
      const s = raw ? JSON.parse(raw) as Session : null;
      if (s && typeof s.token === 'string' && typeof s.user?.id === 'string' &&
          (s.expiresAt === undefined || (typeof s.expiresAt === 'number' && Number.isFinite(s.expiresAt))) &&
          (REAL_MODE ? !s.token.startsWith('mock:') : s.token.startsWith('mock:'))) value = s;
    } catch { /* Bozuk kayıt oturum sayılmaz. */ }
    cache = { raw, value };
  }
  const s = cache.value;
  return s?.expiresAt !== undefined && s.expiresAt <= Date.now() ? null : s;
}
function emit() { listeners.forEach((l) => l()); }
function subscribe(cb: () => void) {
  listeners.add(cb);
  const onStorage = (e: StorageEvent) => { if (e.key === KEY || e.key === null) cb(); };
  window.addEventListener('storage', onStorage);
  return () => { listeners.delete(cb); window.removeEventListener('storage', onStorage); };
}

export const getSession = (): Session | null => read();
export const getToken = (): string | null => read()?.token ?? null;
export function setSession(s: Session): void {
  if (typeof window === 'undefined') return;
  const raw = JSON.stringify(s);
  cache = { raw, value: s };
  try { window.localStorage.setItem(KEY, raw); } catch { memoryOnly = true; }
  emit();
}
export function clearSession(): void {
  cache = { raw: null, value: null };
  validatedToken = null;
  if (typeof window !== 'undefined') {
    try { window.localStorage.removeItem(KEY); } catch { memoryOnly = true; }
  }
  emit();
}

/** Eski bir isteğin 401'i daha yeni açılan oturumu kapatmasın. */
export function handleUnauthorized(token: string | null): void {
  if (token !== getToken()) return;
  clearSession();
  redirectToSignIn();
}

export function storeAuthSession(res: LoginResponse): Session {
  const s = { token: res.accessToken, user: res.user, expiresAt: Date.now() + res.expiresIn * 1000 };
  setSession(s);
  return s;
}
export async function signIn(req: LoginRequest): Promise<Session> {
  const { api } = await import('./api');
  return storeAuthSession(await api.login(req));
}
export async function registerAccount(req: RegisterRequest): Promise<Session> {
  const { api } = await import('./api');
  return storeAuthSession(await api.register(req));
}

/** Yenilenen sayfada JWT'yi /me ile bir kez doğrula; eşzamanlı hook'lar aynı isteği paylaşır. */
export async function validateSession(): Promise<Session | null> {
  const s = getSession();
  if (!s || !REAL_MODE || validatedToken === s.token) return s;
  if (validation?.token === s.token) return validation.promise;
  const promise = (async () => {
    const { api } = await import('./api');
    const { user } = await api.me();
    if (getToken() !== s.token) return getSession();
    validatedToken = s.token;
    setSession({ ...s, user });
    return getSession();
  })();
  validation = { token: s.token, promise };
  try { return await promise; } finally { if (validation?.promise === promise) validation = null; }
}

/**
 * Oturum hook'u. `ready` istemcide localStorage okunduktan sonra true olur (hidrasyon uyuşmazlığı olmasın diye
 * ilk boyamada session null, ready false). Sayfalar `ready && !session` ise /giris'e yönlendirir.
 */
export function useSession(): { session: Session | null; user: User | null; ready: boolean; signOut: () => void } {
  const session = useSyncExternalStore(subscribe, read, () => null);
  const ready = useSyncExternalStore(() => () => {}, () => true, () => false);
  const pathname = usePathname();
  useEffect(() => {
    if (!ready) return;
    if (!session) { redirectToSignIn(); return; }
    void validateSession().catch(() => { /* API hatası çağıran ekranda gösterilir. */ });
    if (session.expiresAt === undefined) return;
    const timer = setTimeout(() => {
      if (cache.value?.token === session.token) { clearSession(); redirectToSignIn(); }
    }, Math.min(Math.max(0, session.expiresAt - Date.now()), 2_147_483_647));
    return () => clearTimeout(timer);
  }, [ready, session, pathname]);
  return { session, user: session?.user ?? null, ready, signOut: clearSession };
}
