import type * as Api from '../../../../../../packages/shared/src/api';
import { Clock } from '../../../shared/kernel/clock';
import { fail } from '../../../shared/kernel/errors';
import { MarketRepository } from '../domain/market.repository.port';
import type { MarketReaderPort as MarketReader } from './market.port';
import { snapshotDto } from './views';
export class GetPriceHistory {
    constructor(private readonly markets: MarketReader, private readonly repo: MarketRepository, private readonly clock: Clock) {
    }
    async execute(id: string, range = '24h'): Promise<Api.PriceHistoryResponse> {
        await this.markets.get(id);
        if (range !== '24h')
            fail('INVALID_RANGE', 'Yalnız 24h aralığı destekleniyor.');
        const points = await this.repo.history(id, new Date(this.clock.now().getTime() - 86400000).toISOString());
        return {
            marketId: id, range: '24h', points: points.map(snapshotDto)
        };
    }
}
