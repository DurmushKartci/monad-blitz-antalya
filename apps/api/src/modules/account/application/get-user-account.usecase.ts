import type * as Api from '../../../../../../packages/shared/src/api';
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
    constructor(private readonly repo: AccountRepository, private readonly assets: AssetReader, private readonly markets: MarketReader, private readonly balances: GetBalance, private readonly shares: GetPoolShare, private readonly pending?: PendingReadings) {
    }
    async execute(id: string, user: User): Promise<Api.UserResponse> {
        if (id !== user.id)
            fail('FORBIDDEN', 'Yalnız kendi hesabınızı görebilirsiniz.', 403);
        const [panels, connections, markets] = await Promise.all([this.assets.panels({
                userId: id
            }), this.assets.connections({
                userId: id
            }), this.markets.list()]);
        const panelIds = [...panels.map(p => p.id), `sim:${id}:panel`];
        const connectionIds = [...connections.map(c => c.id), `sim:${id}:connection`];
        const readings = await this.repo.readings(panelIds, connectionIds);
        const recentTrades = await this.repo.trades(id), certificates = await this.repo.certificates(id);
        const dailySummaries = await this.repo.dailySummaries(id, panelIds, connectionIds);
        const simulatedReadings = readings.filter(r => r.simulated).map(({ tx: _tx, blockNumber: _block, shortfallWh: _s, handled: _h, ...r }) => ({ ...r, simulated: true as const }));
        const simulatedTrades = recentTrades.filter(r => r.simulated).map(({ tx: _tx, connectionId: _c, ...r }) => ({ ...r, simulated: true as const }));
        const simulatedCertificates = certificates.filter(r => r.simulated).map(({ tx: _tx, ...r }) => ({ ...r, simulated: true as const }));
        const balances = await Promise.all(markets.map(market => this.balances.execute(user, market)));
        const poolShares = await Promise.all(markets.map(market => this.shares.execute(user.id, user.wallet as `0x${string}`, market.chainId)));
        const pending = (await this.pending?.list() || []).filter(r => r.userId === id);
        return {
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
