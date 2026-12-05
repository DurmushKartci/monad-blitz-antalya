import type * as Api from '../../../../../../packages/shared/src/api';
import type { AssetReaderPort as AssetReader } from '../../asset/application/asset.port';
import type { TradeReaderPort as TradeReader } from '../../trading/application/trading.port';
import { tradeDto } from '../../trading/application/views';
import type { PriceHistoryReader as GetPriceHistory, MarketReaderPort as MarketReader } from '../../../shared/kernel/market.port';
export class GetMarket {
    constructor(private readonly markets: MarketReader, private readonly assets: AssetReader, private readonly history: GetPriceHistory, private readonly trades: TradeReader) {
    }
    async execute(id: string): Promise<Api.MarketResponse> {
        const [market, panels, connections, history, trades] = await Promise.all([
            this.markets.get(id), this.assets.panels({
                marketId: id
            }), this.assets.connections({
                marketId: id
            }), this.history.execute(id),
            this.trades.recent(id),
        ]);
        return {
            market, panels, connections, priceHistory: history.points, recentTrades: trades.map(tradeDto)
        };
    }
}
