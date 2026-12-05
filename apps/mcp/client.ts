import { API_ROUTES } from '../../packages/shared/src/api.ts';
import type { ClockResponse, MarketsResponse, MarketResponse, PriceHistoryResponse, UserResponse, CertificateResponse, LoginResponse } from '../../packages/shared/src/api.ts';

export class ApiFailure extends Error {
  constructor(public status: number, message: string) { super(message); }
}
export interface Config { url?: string; email?: string; password?: string }
/** Seçili okuma uçları dışında yalnız JWT almak için login çağrılır. */
export class ApiClient {
  private session?: { token: string; userId: string; expiresAt: number };
  private loggingIn?: Promise<void>;
  private readonly base: string;
  constructor(private readonly config: Config = {}) {
    const url = new URL(config.url ?? 'http://localhost:4102');
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.search || url.hash) {
      throw new Error('API adresi geçerli bir HTTP(S) adresi olmalı; kimlik bilgisi içermemeli.');
    }
    this.base = url.href.replace(/\/$/, '');
  }
  private async request<T>(path: string, token?: string, login?: { email: string; password: string }): Promise<T> {
    let response: Response;
    try {
      response = await fetch(this.base + path, {
        method: login ? 'POST' : 'GET', redirect: 'error', signal: AbortSignal.timeout(5000),
        headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(login ? { 'Content-Type': 'application/json' } : {}) },
        ...(login ? { body: JSON.stringify(login) } : {})
      });
    } catch { throw new ApiFailure(0, 'API sunucusuna ulaşılamadı veya istek zaman aşımına uğradı.'); }
    // Backend hata gövdeleri kimlik bilgisi yansıtabileceğinden dışarı aktarılmaz.
    if (!response.ok) throw new ApiFailure(response.status, response.status === 404 ? 'Kayıt bulunamadı.' : response.status === 401 ? 'Giriş başarısız veya oturum süresi dolmuş.' : `API isteği başarısız (HTTP ${response.status}).`);
    try { return await response.json() as T; }
    catch { throw new ApiFailure(502, 'API geçerli JSON döndürmedi.'); }
  }
  private async authenticate(): Promise<void> {
    if (!this.config.email || !this.config.password) throw new ApiFailure(401, 'Bu araç giriş gerektirir. GUNES_PAYI_EMAIL ve GUNES_PAYI_PASSWORD ortam değişkenlerini tanımlayın.');
    const result = await this.request<LoginResponse>(API_ROUTES.login.path, undefined, { email: this.config.email, password: this.config.password });
    if (!result.accessToken || !result.user?.id || !Number.isFinite(result.expiresIn)) throw new ApiFailure(502, 'API giriş yanıtı geçersiz.');
    this.session = { token: result.accessToken, userId: result.user.id, expiresAt: Date.now() + result.expiresIn * 1000 };
  }
  private async accountSession() {
    if (!this.session || this.session.expiresAt <= Date.now() + 1000) {
      this.loggingIn ??= this.authenticate().finally(() => { this.loggingIn = undefined; });
      await this.loggingIn;
    }
    return this.session!;
  }
  markets() { return this.request<MarketsResponse>(API_ROUTES.markets.path); }
  market(id: string) { return this.request<MarketResponse>(API_ROUTES.market.path.replace(':id', encodeURIComponent(id))); }
  history(id: string) { return this.request<PriceHistoryResponse>(API_ROUTES.priceHistory.path.replace(':id', encodeURIComponent(id))); }
  clock() { return this.request<ClockResponse>(API_ROUTES.clock.path); }
  certificate(no: string) { return this.request<CertificateResponse>(API_ROUTES.certificate.path.replace(':no', encodeURIComponent(no))); }
  async account(): Promise<UserResponse> {
    const session = await this.accountSession();
    try { return await this.request<UserResponse>(API_ROUTES.user.path.replace(':id', encodeURIComponent(session.userId)), session.token); }
    catch (error) { if (error instanceof ApiFailure && error.status === 401) this.session = undefined; throw error; }
  }
}
