import type * as Api from '../../../../../../packages/shared/src/api';
import { demoMarketIds } from '../../../shared/config/demo-markets';
import { fail } from '../../../shared/kernel/errors';
import type { AssetReaderPort as AssetReader } from '../../asset/application/asset.port';
import type { User } from '../../identity/application/user-view';
import { userDto } from '../../identity/application/user-view';
import type { MarketReaderPort as MarketReader } from '../../../shared/kernel/market.port';
import type { BalanceReader as GetBalance, PoolShareReader as GetPoolShare } from '../../trading/application/trading.port';
import { tradeDto } from '../../trading/application/views';
import { AccountRepository } from '../domain/account.repository.port';
import { PendingReadings } from '../../simulator/application/pending.port';
export class GetUserAccount {
    private readonly cache = new Map<string, { value: unknown; at: number }>();
    private readonly inflight = new Map<string, Promise<unknown>>();
    private async chainRead<T>(key: string, read: () => Promise<T>): Promise<{ value?: T; stale: boolean }> {
        const cached = this.cache.get(key);
        if (cached && Date.now() - cached.at < 15_000) return { value: cached.value as T, stale: false };
        let work = this.inflight.get(key) as Promise<T> | undefined;
        if (!work) {
            work = Promise.resolve().then(read).then(value => {
                this.cache.delete(key);
                this.cache.set(key, { value, at: Date.now() });
                if (this.cache.size > 2000) this.cache.delete(this.cache.keys().next().value!);
                return value;
            }).finally(() => this.inflight.delete(key));
            this.inflight.set(key, work);
        }
        let timer: ReturnType<typeof setTimeout> | undefined;
        try {
            const value = await Promise.race([work, new Promise<never>((_, reject) => {
                timer = setTimeout(() => reject(new Error('Account chain read timeout')), 2500);
            })]);
            return { value, stale: false };
        } catch {
            return { value: cached?.value as T | undefined, stale: true };
        } finally { clearTimeout(timer); }
    }
    private async measured<T>(name: string, read: () => Promise<T>): Promise<T> {
        const start = Date.now();
        try { return await read(); }
        finally {
            const ms = Date.now() - start;
            if (ms >= 250) console.warn(`[account.db] ${name}: ${ms}ms`);
        }
    }
    constructor(private readonly repo: AccountRepository, private readonly assets: AssetReader, private readonly markets: MarketReader, private readonly balances: GetBalance, private readonly shares: GetPoolShare, private readonly pending?: PendingReadings) {
    }
    async execute(id: string, user: User): Promise<Api.UserResponse & { stale: boolean }> {
        if (id !== user.id)
            fail('FORBIDDEN', 'Yalnız kendi hesabınızı görebilirsiniz.', 403);
        const [panels, connections, markets] = await Promise.all([this.measured('panels', () => this.assets.panels({
                userId: id
            })), this.measured('connections', () => this.assets.connections({
                userId: id
            })), this.measured('markets', () => this.markets.list())]);
        const panelIds = [...panels.map(p => p.id), `sim:${id}:panel`];
        const connectionIds = [...connections.map(c => c.id), `sim:${id}:connection`];
        const relevant = new Set([...panels, ...connections].map(asset => asset.marketId).concat(demoMarketIds()));
        const selected = markets.filter(market => relevant.has(market.id));
        const [readings, recentTrades, certificates, dailySummaries, balanceReads, shareReads, pendingRows] = await Promise.all([
            this.measured('readings', () => this.repo.readings(panelIds, connectionIds)),
            this.measured('trades', () => this.repo.trades(id)),
            this.measured('certificates', () => this.repo.certificates(id)),
            this.measured('dailySummaries', () => this.repo.dailySummaries(id, panelIds, connectionIds)),
            Promise.all(selected.map(m => this.chainRead(`balance:${id}:${m.id}`, () => this.balances.execute(user, m)))),
            Promise.all(selected.map(m => this.chainRead(`share:${id}:${m.id}`, () => this.shares.execute(id, user.wallet as `0x${string}`, m.chainId)))),
            this.pending?.list() || Promise.resolve([])
        ]);
        const simulatedReadings = readings.filter(r => r.simulated).map(({ tx: _tx, blockNumber: _block, shortfallWh: _s, handled: _h, ...r }) => ({ ...r, simulated: true as const }));
        const simulatedTrades = recentTrades.filter(r => r.simulated).map(({ tx: _tx, connectionId: _c, ...r }) => ({ ...r, simulated: true as const }));
        const simulatedCertificates = certificates.filter(r => r.simulated).map(({ tx: _tx, ...r }) => ({ ...r, simulated: true as const }));
        const balances = balanceReads.flatMap(r => r.value ? [r.value] : []);
        const poolShares = shareReads.flatMap(r => r.value ? [r.value] : []);
        const pending = pendingRows.filter(r => r.userId === id);
        return {
            stale: [...balanceReads, ...shareReads].some(r => r.stale),
            pendingProductionWh: pending.filter(r => r.kind === 'production').reduce((n, r) => n + r.wh, 0),
            pendingConsumptionWh: pending.filter(r => r.kind === 'consumption').reduce((n, r) => n + r.wh, 0),
            dailySummaries, simulatedHistory: { readings: simulatedReadings, recentTrades: simulatedTrades, certificates: simulatedCertificates },
            user: userDto(user), panels, connections, balances, poolShares,
            recentTrades: recentTrades.filter(r => !r.simulated).map(tradeDto),
            readings: readings.filter(r => !r.simulated && r.tx && r.blockNumber).map(({ shortfallWh: _s, handled: _h, ...r }) => ({ ...r, tx: r.tx!, blockNumber: r.blockNumber! })),
            certificates: certificates.filter(r => !r.simulated && r.tx).map(r => ({ ...r, tx: r.tx! }))
        };
    }
}
