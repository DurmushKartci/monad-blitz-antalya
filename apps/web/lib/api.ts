import type { LoginResponse, RegisterResponse } from '@gunes-payi/shared';
import { handleUnauthorized, storeAuthSession, type ExampleId, type Session } from './session';
import { ApiException, errorMessage, type ApiKey, type Req, type Res } from './transport';
export { ApiException, errorMessage };
export type { ApiKey };
export const API_URL = (process.env.NEXT_PUBLIC_API_URL ?? '').trim().replace(/\/+$/, '');
export let IS_MOCK = API_URL === '';
/** Auth replies deliberately have no accessToken in browser JavaScript. */
export function configureMode(mock: boolean) { IS_MOCK = mock; }
export type PublicAuth<T> = Omit<T, 'accessToken' | 'tokenType'>;
export async function call<K extends ApiKey>(key: K, req: Req<K>): Promise<Res<K>> {
  const url = key === 'login' || key === 'register' ? `/api/oturum/${key}` : `/api/veri/${key}`;
  const auth = key === 'login' || key === 'register';
  const controller = new AbortController();
  const timeout = auth ? setTimeout(() => controller.abort(), 30_000) : undefined;
  try {
    let res: Response;
    try { res = await fetch(url, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(req), cache: 'no-store', ...(auth ? { signal: controller.signal } : {}) }); }
    catch (err) {
      if (controller.signal.aborted) throw err;
      throw new ApiException(0, 'NETWORK', 'Sunucuya ulaşılamadı. Bağlantını kontrol edip tekrar dene.');
    }
    let data;
    try { data = await res.json(); } catch (err) {
      if (controller.signal.aborted) throw err;
      throw new ApiException(res.status || 502, 'INVALID_RESPONSE', 'Sunucudan geçerli yanıt alınamadı. Tekrar dene.');
    }
    if (!res.ok) {
      if (res.status === 401 && !auth) handleUnauthorized();
      throw new ApiException(res.status, data.error?.code ?? 'ERROR', data.error?.message ?? 'İşlem tamamlanamadı. Tekrar dene.');
    }
    return data as Res<K>;
  } catch (err) {
    if (controller.signal.aborted) throw new ApiException(0, 'TIMEOUT', 'İşlem zaman aşımına uğradı. Lütfen tekrar dene.');
    throw err;
  } finally {
    if (timeout !== undefined) clearTimeout(timeout);
  }
}
/* ------------------------------- adlı uçlar ------------------------------- */

export const getClock = () => call('clock', {});

export const api = {
  getClock,
  register: (req: Req<'register'>) => call('register', req),
  login: (req: Req<'login'>) => call('login', req),
  me: () => call('me', {}),
  markets: () => call('markets', {}),
  market: (id: string) => call('market', { id }),
  priceHistory: (id: string) => call('priceHistory', { id, range: '24h' }),
  user: (id: string) => call('user', { id }),
  createPanel: async (req: Req<'createPanel'>) => {
    const result = await call('createPanel', req);
    // Only the panel-creation screen navigates; background API callers keep their context.
    if (typeof window !== 'undefined' && window.location.pathname === '/panel/yeni') {
      window.location.assign('/hesabim/paneller');
    }
    return result;
  },
  createConnection: (req: Req<'createConnection'>) => call('createConnection', req),
  panelRule: (req: Req<'panelRule'>) => call('panelRule', req),
  connectionRule: (req: Req<'connectionRule'>) => call('connectionRule', req),
  buy: (req: Req<'buy'>) => call('buy', req),
  sell: (req: Req<'sell'>) => call('sell', req),
  claim: (req: Req<'claim'>) => call('claim', req),
  deposit: (req: Req<'deposit'>) => call('deposit', req),
  withdraw: (req: Req<'withdraw'>) => call('withdraw', req),
  retire: (req: Req<'retire'>) => call('retire', req),
  certificate: (no: string) => call('certificate', { no }),
};

/** Giriş/kayıt cevabını oturuma yazar. */
export function startSession(res: PublicAuth<LoginResponse>): Session {
  return storeAuthSession(res);
}


export function signInAsExample(id: ExampleId): void {
  if (!IS_MOCK) return;
  void api.login({ email: `${id}@example.invalid`, password: 'ornek' }).then(res => {
    storeAuthSession(res); window.location.reload();
  });
}
