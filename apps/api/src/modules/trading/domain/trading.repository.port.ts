import { Trade } from './trade.ts';
export const TRADING_REPOSITORY = Symbol('TradingRepository');
export interface TradingRepository {
    recent(marketId: string): Promise<Trade[]>;
    byHash(hash: string): Promise<Trade>;
}
