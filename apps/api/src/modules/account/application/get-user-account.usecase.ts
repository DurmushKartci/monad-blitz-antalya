import type * as Api from '../../../../../../packages/shared/src/api';
import { fail } from '../../../shared/kernel/errors';
import type { AssetReaderPort as AssetReader } from '../../asset/application/asset.port';
import type { User } from '../../identity/application/user-view';
import { userDto } from '../../identity/application/user-view';
import type { MarketReaderPort as MarketReader } from '../../market/application/market.port';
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
        const sourceIds = [...panels, ...connections].map(item => item.id);
        const readings = sourceIds.length ? await this.repo.readings(panels.map(p => p.id), connections.map(c => c.id)) : [];
        const recentTrades = await this.repo.trades(id), certificates = await this.repo.certificates(id);
        const balances = await Promise.all(markets.map(market => this.balances.execute(user, market)));
        const poolShares = await Promise.all(markets.map(market => this.shares.execute(user.id, user.wallet as `0x${string}`, market.chainId)));
        const pending = (await this.pending?.list() || []).filter(r => r.userId === id);
        return {
            pendingProductionWh: pending.filter(r => r.kind === 'production').reduce((n, r) => n + r.wh, 0),
            pendingConsumptionWh: pending.filter(r => r.kind === 'consumption').reduce((n, r) => n + r.wh, 0),
            user: userDto(user), panels, connections, balances, poolShares, recentTrades: recentTrades.map(tradeDto), readings: readings.map(({ shortfallWh: _s, handled: _h, ...reading }) => reading), certificates
        };
    }
}
