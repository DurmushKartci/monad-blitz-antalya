import { Market } from './market.ts';
import { Snapshot } from './snapshot.ts';
export const MARKET_REPOSITORY = Symbol('MarketRepository');
export interface MarketRepository {
    list(): Promise<Market[]>;
    get(id: string): Promise<Market | null>;
    history(id: string, since: string, demoRange?: { since: string; until: string }): Promise<Snapshot[]>;
}
