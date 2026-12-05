'use client';
import { createContext, useContext, useEffect, useState, useSyncExternalStore } from 'react';
import type { LoginRequest, RegisterRequest, User } from '@gunes-payi/shared';

/** Only public user information is kept in memory. JWT stays in gp_session httpOnly cookie. */
export interface Session { user: User; expiresAt?: number }
export const SessionContext = createContext<Session | null>(null);
export const EXAMPLE_ACCOUNTS = [
  { id: 'ayse', name: 'Ayşe', desc: 'Üretici (2 panel)' },
  { id: 'mehmet', name: 'Mehmet', desc: 'Tüketici' },
  { id: 'elif', name: 'Elif', desc: 'Üretici ve tüketici' },
  { id: 'can', name: 'Can', desc: 'İki pazarda' },
] as const;
export type ExampleId = (typeof EXAMPLE_ACCOUNTS)[number]['id'];
let current: Session | null | undefined;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach(l => l());
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
export const getSession = () => current ?? null;
/** Compatibility helper: a browser can never read the JWT. */
export const getToken = (): null => null;
export const isProtectedPath = (path: string) => /^\/(hesabim|panel|baglanti)(\/|$)/.test(path);
export function redirectToSignIn() {
  if (typeof window !== 'undefined' && isProtectedPath(window.location.pathname)) {
    window.location.replace(`/giris?next=${encodeURIComponent(window.location.pathname + window.location.search)}`);
  }
}
export function setSession(s: Session) { current = { user: s.user, expiresAt: s.expiresAt }; emit(); }
export function clearSession() {
  current = null; emit();
  if (typeof window !== 'undefined') void fetch('/api/oturum/logout', { method: 'POST' }).then(() => window.location.assign('/'));
}
export function handleUnauthorized() { current = null; emit(); redirectToSignIn(); }
/** Keep post-login navigation independent of prefetched RSC/router state. */
export function authDestination(search: string): string {
  const next = new URLSearchParams(search).get('next');
  if (!next || !next.startsWith('/') || next.startsWith('//') || next.includes('\\') || /[\u0000-\u001f]/.test(next)) return '/hesabim';
  const path = new URL(next, 'https://local.invalid').pathname;
  return /^\/(giris|kayit)(\/|$)/.test(path) ? '/hesabim' : next;
}
export function storeAuthSession(res: { user: User; expiresIn?: number }): Session {
  const session = { user: res.user, expiresAt: res.expiresIn ? Date.now() + res.expiresIn * 1000 : undefined };
  setSession(session);
  if (typeof window !== 'undefined' && window.location.pathname === '/giris') {
    window.location.assign(authDestination(window.location.search));
  }
  return session;
}
export async function signIn(req: LoginRequest) { const { api } = await import('./api'); return storeAuthSession(await api.login(req)); }
export async function registerAccount(req: RegisterRequest) { const { api } = await import('./api'); return storeAuthSession(await api.register(req)); }
export async function validateSession() {
  const { api } = await import('./api');
  const { user } = await api.me(); setSession({ user }); return getSession();
}
export function useSession() {
  const initial = useContext(SessionContext);
  const value = useSyncExternalStore(subscribe, () => current, () => undefined);
  const session = value === undefined ? initial : value;
  const [ready, setReady] = useState(false);
  useEffect(() => {
    setReady(true);
    // Remove the previous implementation's persistent token without reading it.
    try { window.localStorage.removeItem('gp.session'); } catch { /* unavailable */ }
  }, []);
  return { session, user: session?.user ?? null, ready: ready || !!initial, signOut: clearSession };
}
