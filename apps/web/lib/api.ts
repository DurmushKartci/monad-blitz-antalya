import { API_ROUTES } from '@gunes-payi/shared';
import type { ApiContract, ApiError, UserResponse, MarketResponse } from '@gunes-payi/shared';
import clockMock from '@gunes-payi/shared/mocks/clock.json';
import marketsMock from '@gunes-payi/shared/mocks/markets.json';
import marketGunesli from '@gunes-payi/shared/mocks/market.gunesli.json';
import marketAntalya from '@gunes-payi/shared/mocks/market.antalya-osb.json';
import histGunesli from '@gunes-payi/shared/mocks/price-history.gunesli.json';
import histAntalya from '@gunes-payi/shared/mocks/price-history.antalya-osb.json';
import userAyse from '@gunes-payi/shared/mocks/user.ayse.json';
import userMehmet from '@gunes-payi/shared/mocks/user.mehmet.json';
import userElif from '@gunes-payi/shared/mocks/user.elif.json';
import userCan from '@gunes-payi/shared/mocks/user.can.json';
import loginMock from '@gunes-payi/shared/mocks/login.json';
import registerMock from '@gunes-payi/shared/mocks/register.json';
import meMock from '@gunes-payi/shared/mocks/me.json';
import createPanelMock from '@gunes-payi/shared/mocks/createPanel.json';
import createConnectionMock from '@gunes-payi/shared/mocks/createConnection.json';
import panelRuleMock from '@gunes-payi/shared/mocks/panelRule.json';
import connectionRuleMock from '@gunes-payi/shared/mocks/connectionRule.json';
import buyMock from '@gunes-payi/shared/mocks/buy.json';
import sellMock from '@gunes-payi/shared/mocks/sell.json';
import claimMock from '@gunes-payi/shared/mocks/claim.json';
import depositMock from '@gunes-payi/shared/mocks/deposit.json';
import withdrawMock from '@gunes-payi/shared/mocks/withdraw.json';
import retireMock from '@gunes-payi/shared/mocks/retire.json';
import certificateMock from '@gunes-payi/shared/mocks/certificate.json';
import { getSession, getToken, setSession, storeAuthSession, handleUnauthorized, type ExampleId, type Session } from './session';

/** NEXT_PUBLIC_API_URL boşsa mock modu; doluysa gerçek backend. Sayfalar farkı bilmez. */
export const API_URL = (process.env.NEXT_PUBLIC_API_URL ?? '').trim().replace(/\/+$/, '');
export const IS_MOCK = API_URL === '';

export type ApiKey = Extract<keyof ApiContract, keyof typeof API_ROUTES>;
type Req<K extends ApiKey> = NonNullable<ApiContract[K]>['request'];
type Res<K extends ApiKey> = NonNullable<ApiContract[K]>['response'];

/** Backend (ya da mock) hatası; message Türkçe. */
export class ApiException extends Error {
  constructor(public status: number, public code: string, message: string) { super(message); }
}

const GENERIC_ERR = 'Bir şey ters gitti. Biraz sonra tekrar dene.';
const NET_ERR = 'Sunucuya ulaşılamadı. Bağlantını kontrol edip tekrar dene.';

/** Hata nesnesinden kullanıcıya gösterilecek Türkçe mesaj. */
export const errorMessage = (e: unknown): string => (e instanceof ApiException ? e.message : e instanceof Error ? e.message : GENERIC_ERR);

/* ------------------------------ mock katmanı ------------------------------ */

const USERS = { ayse: userAyse, mehmet: userMehmet, elif: userElif, can: userCan } as unknown as Record<string, UserResponse>;
const MARKET_DETAIL = { gunesli: marketGunesli, 'antalya-osb': marketAntalya } as unknown as Record<string, MarketResponse>;
const HISTORY = { gunesli: histGunesli, 'antalya-osb': histAntalya } as unknown as Record<string, Res<'priceHistory'>>;
const delay = (ms = 250) => new Promise((r) => setTimeout(r, ms));
const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
const fail = (status: number, code: string, message: string): never => { throw new ApiException(status, code, message); };

function mockUserIdFromToken(): string | null {
  const t = getToken();
  return t && t.startsWith('mock:') ? t.slice(5) : null;
}
function needSession() {
  const s = getSession();
  if (!s) fail(401, 'UNAUTHORIZED', 'Önce giriş yapmalısın.');
  return s as Session;
}

/** Oturumdaki kullanıcı örnek hesaplardan biri değilse (yeni kayıt) boş hesap döner. */
function emptyAccount(s: Session): UserResponse {
  return { user: s.user, panels: [], connections: [], balances: [], poolShares: [], recentTrades: [], readings: [], certificates: [] };
}

async function mockCall<K extends ApiKey>(key: K, req: Req<K>): Promise<Res<K>> {
  await delay();
  const r = req as Record<string, unknown>;
  const out = (v: unknown) => clone(v) as Res<K>;
  switch (key) {
    case 'clock': return out(clockMock);
    case 'markets': return out(marketsMock);
    case 'market': {
      const d = MARKET_DETAIL[String(r.id)];
      return d ? out(d) : fail(404, 'NOT_FOUND', 'Böyle bir pazar yok.');
    }
    case 'priceHistory': {
      const d = HISTORY[String(r.id)];
      return d ? out(d) : fail(404, 'NOT_FOUND', 'Böyle bir pazar yok.');
    }
    case 'login': {
      const { email, password } = r as { email: string; password: string };
      if (!email || !password || password === 'hatali') return fail(401, 'INVALID_CREDENTIALS', 'E-posta ya da şifre hatalı.');
      const hit = Object.values(USERS).find((u) => u.user.email.toLowerCase() === email.trim().toLowerCase());
      const base = clone(loginMock) as Res<'login'>;
      // Örnek e-posta eşleşmezse Ayşe ile girilir (demo kolaylığı).
      if (hit) base.user = clone(hit.user);
      base.accessToken = `mock:${base.user.id}`;
      return base as Res<K>;
    }
    case 'register': {
      const { email, name } = r as { email: string; name: string };
      if (Object.values(USERS).some((u) => u.user.email.toLowerCase() === email.trim().toLowerCase()))
        return fail(409, 'EMAIL_TAKEN', 'Bu e-posta ile zaten bir hesap var.');
      const base = clone(registerMock) as Res<'register'>;
      base.user = { ...base.user, id: `yeni-${Date.now().toString(36)}`, name, email, walletAddress: '0x84C2d1aB09E5f3a7B6c4D8e2F1a9B3c5D7e9E981' };
      base.accessToken = `mock:${base.user.id}`;
      return base as Res<K>;
    }
    case 'me': {
      const s = needSession();
      return out({ user: s.user });
    }
    case 'user': {
      const s = needSession();
      if (String(r.id) !== s.user.id) return fail(403, 'FORBIDDEN', 'Bu hesabı görme yetkin yok.');
      return out(USERS[s.user.id] ?? emptyAccount(s));
    }
    case 'createPanel': needSession(); return out(createPanelMock);
    case 'createConnection': needSession(); return out(createConnectionMock);
    case 'panelRule': needSession(); return out(panelRuleMock);
    case 'connectionRule': needSession(); return out(connectionRuleMock);
    case 'buy': needSession(); return out(buyMock);
    case 'sell': needSession(); return out(sellMock);
    case 'claim': needSession(); return out(claimMock);
    case 'deposit': needSession(); return out(depositMock);
    case 'withdraw': needSession(); return out(withdrawMock);
    case 'retire': needSession(); return out(retireMock);
    case 'certificate': {
      const c = certificateMock as unknown as Res<'certificate'>;
      return String(r.no) === c.certificate.no ? out(c) : fail(404, 'NOT_FOUND', 'Böyle bir sertifika yok.');
    }
    default: return fail(400, 'BAD_REQUEST', GENERIC_ERR);
  }
}

/* ----------------------------- gerçek backend ----------------------------- */

function buildPath(key: ApiKey, req: Record<string, unknown>): { url: string; body?: unknown } {
  const route = API_ROUTES[key] as { method: string; path: string };
  const rest: Record<string, unknown> = { ...req };
  let path = route.path;
  if (path.includes(':id')) { path = path.replace(':id', encodeURIComponent(String(rest.id))); delete rest.id; }
  if (path.includes(':no')) { path = path.replace(':no', encodeURIComponent(String(rest.no))); delete rest.no; }
  delete rest.range; // range=24h path'te sabit
  if (key === 'events') {
    const query = new URLSearchParams();
    for (const [k, v] of Object.entries(rest)) if (v !== undefined) query.set(k, String(v));
    if (query.size) path += `?${query}`;
  }
  if (route.method === 'GET') return { url: API_URL + path };
  // Backend PUT uçları da { rule } zarfını bekler (PanelRuleDto / ConnectionRuleDto).
  return { url: API_URL + path, body: rest };
}

async function realCall<K extends ApiKey>(key: K, req: Req<K>): Promise<Res<K>> {
  const route = API_ROUTES[key] as { method: string };
  const { url, body } = buildPath(key, req as Record<string, unknown>);
  const headers: Record<string, string> = { Accept: 'application/json' };
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  let res: Response;
  try {
    res = await fetch(url, { method: route.method, headers, body: body !== undefined ? JSON.stringify(body) : undefined });
  } catch {
    throw new ApiException(0, 'NETWORK', NET_ERR);
  }
  let data: unknown = null;
  try { data = await res.json(); } catch { /* gövdesiz cevap */ }
  if (!res.ok) {
    const err = (data as ApiError | null)?.error;
    if (res.status === 401 && key !== 'login' && key !== 'register') handleUnauthorized(token);
    const fallback = res.status === 401 ? 'Oturumun sona erdi. Yeniden giriş yap.'
      : res.status === 409 && key === 'register' ? 'Bu e-posta zaten kayıtlı.' : GENERIC_ERR;
    throw new ApiException(res.status, err?.code ?? 'ERROR', err?.message || fallback);
  }
  return data as Res<K>;
}

/** Tek giriş noktası: mock ↔ gerçek. Hata ApiException fırlatır (message Türkçe). */
export function call<K extends ApiKey>(key: K, req: Req<K>): Promise<Res<K>> {
  return IS_MOCK ? mockCall(key, req) : realCall(key, req);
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
  createPanel: (req: Req<'createPanel'>) => call('createPanel', req),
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
export function startSession(res: Res<'login'>): Session {
  return storeAuthSession(res);
}

/** Yalnız mock modunda: örnek hesaplardan biriyle anında oturum aç ("örnek hesap" menüsü). */
export function signInAsExample(id: ExampleId): void {
  if (!IS_MOCK) return;
  const u = USERS[id].user;
  setSession({ token: `mock:${id}`, user: clone(u) });
}
