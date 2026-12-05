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
import type { User } from '@gunes-payi/shared';
import { ApiException, type ApiKey, type Req, type Res } from './transport';
type Session = { user: User };
const GENERIC_ERR = 'Bir şey ters gitti. Biraz sonra tekrar dene.';
const state = globalThis as typeof globalThis & { __gpMockUsers?: Map<string, User> };
const newUsers = state.__gpMockUsers ??= new Map<string, User>();
const USERS = { ayse: userAyse, mehmet: userMehmet, elif: userElif, can: userCan } as unknown as Record<string, UserResponse>;
const MARKET_DETAIL = { gunesli: marketGunesli, 'antalya-osb': marketAntalya } as unknown as Record<string, MarketResponse>;
const HISTORY = { gunesli: histGunesli, 'antalya-osb': histAntalya } as unknown as Record<string, Res<'priceHistory'>>;
const delay = (ms = 250) => new Promise((r) => setTimeout(r, ms));
const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
const fail = (status: number, code: string, message: string): never => { throw new ApiException(status, code, message); };



/** Oturumdaki kullanıcı örnek hesaplardan biri değilse (yeni kayıt) boş hesap döner. */
function emptyAccount(s: Session): UserResponse {
  return { user: s.user, panels: [], connections: [], balances: [], poolShares: [], recentTrades: [], readings: [], certificates: [] };
}

export async function mockCall<K extends ApiKey>(key: K, req: Req<K>, token?: string): Promise<Res<K>> {
  const userId = token?.startsWith("mock:") ? token.slice(5) : "";
  const user = USERS[userId]?.user ?? newUsers.get(userId);
  const needSession = (): Session => user ? { user } : fail(401, "UNAUTHORIZED", "Önce giriş yapmalısın.");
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
      newUsers.set(base.user.id, base.user);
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
