import type * as Api from '../../../../../../packages/shared/src/api';
import type { MarketReaderPort as MarketReader } from '../../../shared/kernel/market.port';
export class ListMarkets {
    constructor(private readonly markets: MarketReader) {
    }
    async execute(): Promise<Api.MarketsResponse> {
        return {
            markets: await this.markets.list()
        };
    }
}
