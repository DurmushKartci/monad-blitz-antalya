import { DataSource } from 'typeorm';
import { TradingRepository } from '../domain/trading.repository.port';
import { TradeEntity } from './trade.orm-entity.ts';
export class TypeOrmTradingRepository implements TradingRepository {
    constructor(private readonly db: DataSource) {
    }
    recent(marketId: string) {
        return this.db.getRepository(TradeEntity).find({
            where: {
                marketId, simulated: false
            }, order: {
                at: 'DESC'
            }, take: 30
        });
    }
    byHash(hash: string) {
        return this.db.getRepository(TradeEntity).createQueryBuilder('t').where("t.tx ->> 'hash' = :hash", {
            hash
        }).getOneOrFail();
    }
}
