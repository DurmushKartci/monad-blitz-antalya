import { Column, Entity, Index, PrimaryColumn } from 'typeorm';
import type { UnitPrice } from '../../../../../../packages/shared/src/types';
@Entity('pool_snapshots')
export class SnapshotEntity {
    @Index()
    @Column('text', { name: 'demo_time', nullable: true })
    demoTime?: string | null;
    @PrimaryColumn('text')
    id!: string;
    @Index()
    @Column('text', {
        name: 'market_id'
    })
    marketId!: string;
    @Column('text')
    at!: string;
    @Column('double precision', {
        name: 'supply_wh'
    })
    supplyWh!: number;
    @Column('boolean', { default: false })
    projected?: boolean;
    @Column('jsonb')
    price!: UnitPrice;
}
