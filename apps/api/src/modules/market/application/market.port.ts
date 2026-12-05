import type * as Api from '../../../../../../packages/shared/src/api';
import type { Market } from '../../../../../../packages/shared/src/types';
export interface SigningUser {
    id: string;
    wallet: string;
}
export const MARKET_READER = Symbol('MarketReaderPort');
export const PRICE_HISTORY_READER = Symbol('PriceHistoryReader');
export interface MarketReaderPort {
    list(): Promise<Market[]>;
    get(id: string): Promise<Market>;
}
export interface PriceHistoryReader {
    execute(id: string, range?: string): Promise<Api.PriceHistoryResponse>;
}
