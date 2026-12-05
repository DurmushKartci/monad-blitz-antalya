import type { ClockPort } from '../../clock/application/clock.port';
import type * as Api from '../../../../../../packages/shared/src/api';
import { Clock } from '../../../shared/kernel/clock';
import { fail } from '../../../shared/kernel/errors';
import { MarketRepository } from '../domain/market.repository.port';
import type { MarketReaderPort as MarketReader } from '../../../shared/kernel/market.port';
import { snapshotDto } from './views';
export class GetPriceHistory {
    constructor(private readonly markets: MarketReader, private readonly repo: MarketRepository, private readonly clock: Clock, private readonly demo?: ClockPort) {
    }
    async execute(id: string, range = '24h'): Promise<Api.PriceHistoryResponse> {
        await this.markets.get(id);
        if (range !== '24h' && range !== 'demoDay')
            fail('INVALID_RANGE', '24h veya demoDay aralığı destekleniyor.');
        const demoTime = this.demo?.snapshot().demoTime;
        const demoRange = range === 'demoDay' && demoTime ? { since: demoTime.slice(0, 10) + 'T00:00:00.000Z', until: demoTime } : undefined;
        const points = range === 'demoDay' && !demoRange ? [] : await this.repo.history(id,
            new Date(this.clock.now().getTime() - 86400000).toISOString(), demoRange);
        return { marketId: id, range, points: points.map(point => ({ ...snapshotDto(point), demoTime: point.demoTime ?? null })) };
    }
}
