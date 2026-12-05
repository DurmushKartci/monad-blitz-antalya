import { TradingRepository } from '../domain/trading.repository.port';
export class TradeReader {
    constructor(private readonly repo: TradingRepository) {
    }
    recent(marketId: string) {
        return this.repo.recent(marketId);
    }
}
