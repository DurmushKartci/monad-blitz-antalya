import { demoMarketIds } from '../../../shared/config/demo-markets';
import { DataSource, MoreThanOrEqual, In, Between } from 'typeorm';
import { MarketRepository } from '../domain/market.repository.port';
import { MarketEntity } from './market.orm-entity.ts';
import { SnapshotEntity } from './snapshot.orm-entity.ts';
export class TypeOrmMarketRepository implements MarketRepository {
    constructor(private readonly db: DataSource) {
    }
    list() {
        return this.db.getRepository(MarketEntity).find({
            where: { id: In(demoMarketIds()) },
            order: {
                id: 'ASC'
            }
        }).then(rows => rows.map(m => ({ ...m, chainPrice: m.currentPrice })));
    }
    get(id: string) {
        if (!demoMarketIds().includes(id)) return Promise.resolve(null);
        return this.db.getRepository(MarketEntity).findOneBy({
            id
        }).then(m => m ? ({ ...m, chainPrice: m.currentPrice }) : null);
    }
    history(marketId: string, since: string, demoRange?: { since: string; until: string }) {
        return this.db.getRepository(SnapshotEntity).find({
            where: {
                marketId, ...(demoRange ? { demoTime: Between(demoRange.since, demoRange.until) } : { at: MoreThanOrEqual(since) })
            }, order: {
                at: 'DESC'
            }, take: 2000
        }).then(rows => rows.reverse());
    }
}
