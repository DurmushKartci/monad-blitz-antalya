import { fail } from '../../../shared/kernel/errors';
import { MarketRepository } from '../domain/market.repository.port';
export class MarketReader {
    constructor(private readonly repo: MarketRepository) {
    }
    list() {
        return this.repo.list();
    }
    async get(id: string) {
        const market = await this.repo.get(id);
        if (!market)
            fail('MARKET_NOT_FOUND', 'Pazar bulunamadı.', 404);
        return market;
    }
}
