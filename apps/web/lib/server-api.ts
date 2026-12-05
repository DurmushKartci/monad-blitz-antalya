import 'server-only';
import { cache } from 'react';
import { cookies, headers } from 'next/headers';
import type { UnsafeUnwrappedCookies, UnsafeUnwrappedHeaders } from 'next/headers';
import { redirect } from 'next/navigation';
import type { UserResponse } from '@gunes-payi/shared';
import { mockCall } from './mock-api';
import { ApiException, backendPath, type ApiKey, type Req, type Res } from './transport';

export const SESSION_COOKIE = 'gp_session';
const base = () => (process.env.API_URL ?? process.env.NEXT_PUBLIC_API_URL ?? '').trim().replace(/\/+$/, '');
export const isMockServer = () => !base();
export async function backendCall<K extends ApiKey>(key: K, req: Req<K>, token?: string): Promise<Res<K>> {
  if (isMockServer()) return mockCall(key, req, token);
  const { path, method, body } = backendPath(key, req as Record<string, unknown>);
  const url = base();
  // Server fetch requires an absolute origin; deployed /api is resolved against this incoming host by the caller's env.
  if (!/^https?:\/\//.test(url)) {
    const fromHeaders = (h: { get: (name: string) => string | null }) => {
      const origin = `${h.get('x-forwarded-proto') ?? 'http'}://${h.get('host')}`;
      return fetchBackend<Res<K>>(new URL(url.replace(/\/$/, '') + path, origin).href, method, body, token);
    };
    if (process.env.NODE_ENV === 'development') return fromHeaders(headers() as unknown as UnsafeUnwrappedHeaders);
    return headers().then(fromHeaders);
  }
  return fetchBackend(url + path, method, body, token);
}
async function fetchBackend<T>(url: string, method: string, body: unknown, token?: string): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, { method, cache: 'no-store', headers: {
      Accept: 'application/json', ...(body ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    }, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(method === 'GET' ? 20000 : 75000) });
  } catch { throw new ApiException(503, 'NETWORK', 'Sunucuya ulaşılamadı. Biraz sonra tekrar dene.'); }
  const data = await response.json();
  if (!response.ok) throw new ApiException(response.status, data.error?.code ?? 'ERROR', data.error?.message ?? 'İşlem tamamlanamadı.');
  return data;
}
// Keep raw cookie and JWT intermediates outside RSC's awaited debug values.
// Only the public backend result is awaited by a server component.
export function serverCall<K extends ApiKey>(key: K, req: Req<K>): Promise<Res<K>> {
  if (process.env.NODE_ENV === 'development') {
    // Next 15 dev RSC debug serializes awaited request-cookie values. Its supported
    // synchronous compatibility API avoids awaiting the raw jar in development.
    const jar = cookies() as unknown as UnsafeUnwrappedCookies;
    return backendCall(key, req, jar.get(SESSION_COOKIE)?.value);
  }
  return cookies().then(jar => backendCall(key, req, jar.get(SESSION_COOKIE)?.value));
}
export const currentUser = cache(async () => {
  try { return (await serverCall('me', {})).user; }
  catch (e) { if (e instanceof ApiException && e.status === 401) return null; throw e; }
});
export const accountData = cache(async (): Promise<UserResponse | null> => {
  const user = await currentUser();
  return user ? serverCall('user', { id: user.id }) : null;
});
export const marketData = cache(() => serverCall('markets', {}));
export async function requireAccount(next = '/hesabim') {
  const data = await accountData();
  if (!data) redirect(`/giris?next=${encodeURIComponent(next)}`);
  return { data, markets: (await marketData()).markets };
}
