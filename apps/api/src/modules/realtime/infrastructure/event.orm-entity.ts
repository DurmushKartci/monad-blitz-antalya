import { Column, Entity, Index, PrimaryColumn } from 'typeorm';
@Entity('server_events')
export class EventEntity {
    @PrimaryColumn('text')
    id!: string;
    @Column('text', {
        name: 'block_number'
    })
    blockNumber!: string;
    @Column('integer', {
        name: 'log_index'
    })
    logIndex!: number;
    @Index()
    @Column('text', {
        name: 'market_id'
    })
    marketId!: string;
    @Column('jsonb')
    event!: import('../../../../../../packages/shared/src/events').ServerEvent;
}
