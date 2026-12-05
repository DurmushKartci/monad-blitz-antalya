import { DataSource } from 'typeorm';
import { EventHistory } from '../application/event-history.port';
import { EventEntity } from './event.orm-entity';
export class TypeOrmEventHistory implements EventHistory {
    constructor(private readonly db: DataSource) {
    }
    async after(block: string, index: string, marketId?: string) {
        const query = this.db.getRepository(EventEntity).createQueryBuilder('e').where('(e.block_number::numeric > :block OR (e.block_number::numeric = :block AND e.log_index > :index))', {
            block, index
        }).orderBy('e.block_number::numeric', 'ASC').addOrderBy('e.log_index', 'ASC').limit(500);
        if (marketId)
            query.andWhere('e.market_id = :marketId', {
                marketId
            });
        return (await query.getMany()).map(row => row.event);
    }
}
