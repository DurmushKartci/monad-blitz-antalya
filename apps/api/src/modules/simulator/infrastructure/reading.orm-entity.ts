import { Column, Entity, Index, PrimaryColumn } from 'typeorm';
import type { TxRef } from '../../../../../../packages/shared/src/types';
@Entity('readings')
@Index(['kind', 'sourceId', 'slot'], {
    unique: true
})
export class ReadingEntity {
    @Column('boolean', { name: 'simulated_history', default: false })
    simulated?: boolean;
    @PrimaryColumn('text')
    id!: string;
    @Column('text')
    kind!: 'production' | 'consumption';
    @Index()
    @Column('text', {
        name: 'source_id'
    })
    sourceId!: string;
    @Index()
    @Column('text', {
        name: 'market_id'
    })
    marketId!: string;
    @Column('text')
    slot!: string;
    @Column('double precision')
    wh!: number;
    @Column('jsonb', { nullable: true })
    tx!: TxRef | null;
    @Column('text', {
        name: 'block', nullable: true
    })
    blockNumber!: string | null;
    @Column('double precision', {
        name: 'shortfall_wh', default: 0
    })
    shortfallWh!: number;
    @Column('boolean', {
        default: false
    })
    handled!: boolean;
}
