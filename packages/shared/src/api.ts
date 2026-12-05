import type { DailyEnergySummary, SimulatedReading, SimulatedTrade, SimulatedCertificate, BuyRule, Certificate, Connection, ConnectionKind, Id, Market, MarketBalance, MonAmount, Panel, PoolShare, PoolSnapshot, Reading, SellRule, Trade, TxRef, UnitPrice, User, Wh } from './types.ts';
import type { ServerEvent } from './events.ts';
export interface ApiError { error: { code: string; message: string } }
export type ApiResult<T> = T | ApiError;
export type EmptyRequest = Record<string, never>;
export interface IdRequest { id: Id }
export interface RegisterRequest { email: string; password: string; name: string; marketId?: Id }
export interface LoginRequest { email: string; password: string }
export interface LoginResponse { accessToken: string; tokenType: 'Bearer'; expiresIn: number; user: User }
export interface RegisterResponse extends LoginResponse { tx: TxRef; gasFunding: MonAmount; onboarding?: { status: 'success' | 'failed' | 'skipped'; panelId?: Id; connectionId?: Id } }
export type MeRequest = EmptyRequest;
export interface MeResponse { user: User }
export type MarketsRequest = EmptyRequest;
export interface MarketsResponse { markets: Market[] }
export type MarketRequest = IdRequest;
export interface MarketResponse {
  market: Market; panels: Panel[]; connections: Connection[];
  priceHistory: PoolSnapshot[]; recentTrades: Trade[];
}
export interface PriceHistoryRequest extends IdRequest { range: '24h' | 'demoDay' }
export interface PriceHistoryResponse { marketId: Id; range: '24h' | 'demoDay'; points: PoolSnapshot[] }
/** /users/:id yalnız JWT sahibine açıktır; diğer kullanıcı için 403. */
export type UserRequest = IdRequest;
export interface ClockResponse { demoTime: string; slot: number; dayIndex: number; secondsPerSlot: number; running: boolean; nextSettlementInSec: number }
export interface UserResponse {
  dailySummaries?: DailyEnergySummary[];
  simulatedHistory?: { readings: SimulatedReading[]; recentTrades: SimulatedTrade[]; certificates: SimulatedCertificate[] };
  pendingProductionWh?: Wh; pendingConsumptionWh?: Wh;
  user: User; panels: Panel[]; connections: Connection[]; balances: MarketBalance[];
  poolShares: PoolShare[]; recentTrades: Trade[]; readings: Reading[]; certificates: Certificate[];
}
export interface CreatePanelRequest { marketId: Id; name: string; capacityKwp: number; rule: SellRule }
export interface CreatePanelResponse { tx: TxRef; panel: Panel }
export interface CreateConnectionRequest { marketId: Id; name: string; kind: ConnectionKind; rule: BuyRule }
export interface CreateConnectionResponse { tx: TxRef; connection: Connection }
export interface PanelRuleRequest extends IdRequest { rule: SellRule }
export interface PanelRuleResponse { tx: TxRef; panel: Panel }
export interface ConnectionRuleRequest extends IdRequest { rule: BuyRule }
export interface ConnectionRuleResponse { tx: TxRef; connection: Connection }
export interface BuyRequest { marketId: Id; wh: Wh; maxUnitPrice: UnitPrice }
export interface BuyResponse { tx: TxRef; trade: Trade; balance: MarketBalance }
export interface SellRequest { marketId: Id; wh: Wh }
export interface SellResponse { tx: TxRef; poolShare: PoolShare; balance: MarketBalance }
export interface ClaimRequest { marketId: Id }
export interface ClaimResponse { tx: TxRef; amount: MonAmount; poolShare: PoolShare }
/** Bütçe belirli bağlantıya yatırılır/çekilir; gelir çekmek için claim kullanılır. */
export interface DepositRequest { connectionId: Id; amount: MonAmount }
export interface DepositResponse { tx: TxRef; connection: Connection }
export interface WithdrawRequest { connectionId: Id; amount: MonAmount }
export interface WithdrawResponse { tx: TxRef; connection: Connection }
export interface RetireRequest { marketId: Id; wh: Wh; connectionId?: Id }
export interface RetireResponse { tx: TxRef; certificate: Certificate; balance: MarketBalance }
export interface CertificateRequest { no: string }
export interface CertificateResponse { certificate: Certificate }
export interface EventsRequest { marketId?: Id; lastEventId?: string }
/** Her SSE çerçevesi tek ServerEvent taşır; dizi yalnız fixture'dadır. */
export type EventsResponse = ServerEvent;
export const API_ROUTES = {
  clock: { method: 'GET', path: '/clock' },
  register: { method: 'POST', path: '/auth/register' }, login: { method: 'POST', path: '/auth/login' },
  me: { method: 'GET', path: '/me' }, markets: { method: 'GET', path: '/markets' },
  market: { method: 'GET', path: '/markets/:id' },
  priceHistory: { method: 'GET', path: '/markets/:id/price-history?range=24h' },
  user: { method: 'GET', path: '/users/:id' },
  createPanel: { method: 'POST', path: '/panels' }, createConnection: { method: 'POST', path: '/connections' },
  panelRule: { method: 'PUT', path: '/panels/:id/rule' }, connectionRule: { method: 'PUT', path: '/connections/:id/rule' },
  buy: { method: 'POST', path: '/buy' }, sell: { method: 'POST', path: '/sell' },
  claim: { method: 'POST', path: '/claim' }, deposit: { method: 'POST', path: '/deposit' },
  withdraw: { method: 'POST', path: '/withdraw' }, retire: { method: 'POST', path: '/retire' },
  certificate: { method: 'GET', path: '/certificates/:no' }, events: { method: 'GET', path: '/events' }
} as const;
/** Her anahtarın request/response eşleşmesi; id/no path, range/marketId query, kalan alanlar JSON body. */
export interface ApiContract {
  clock?: { request: EmptyRequest; response: ClockResponse };
  register: { request: RegisterRequest; response: RegisterResponse };
  login: { request: LoginRequest; response: LoginResponse };
  me: { request: MeRequest; response: MeResponse };
  markets: { request: MarketsRequest; response: MarketsResponse };
  market: { request: MarketRequest; response: MarketResponse };
  priceHistory: { request: PriceHistoryRequest; response: PriceHistoryResponse };
  user: { request: UserRequest; response: UserResponse };
  createPanel: { request: CreatePanelRequest; response: CreatePanelResponse };
  createConnection: { request: CreateConnectionRequest; response: CreateConnectionResponse };
  panelRule: { request: PanelRuleRequest; response: PanelRuleResponse };
  connectionRule: { request: ConnectionRuleRequest; response: ConnectionRuleResponse };
  buy: { request: BuyRequest; response: BuyResponse };
  sell: { request: SellRequest; response: SellResponse };
  claim: { request: ClaimRequest; response: ClaimResponse };
  deposit: { request: DepositRequest; response: DepositResponse };
  withdraw: { request: WithdrawRequest; response: WithdrawResponse };
  retire: { request: RetireRequest; response: RetireResponse };
  certificate: { request: CertificateRequest; response: CertificateResponse };
  events: { request: EventsRequest; response: EventsResponse };
}
