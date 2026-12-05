import { Column, Entity, Index, PrimaryColumn } from 'typeorm';
import type { SellRule } from '../../../../../../packages/shared/src/types';
@Entity('panels')
export class PanelEntity {
    @PrimaryColumn('text')
    id!: string;
    @Column('text', {
        name: 'chain_id', unique: true
    })
    chainId!: string;
    @Index()
    @Column('text', {
        name: 'user_id'
    })
    userId!: string;
    @Index()
    @Column('text', {
        name: 'market_id'
    })
    marketId!: string;
    @Column('text')
    name!: string;
    @Column('double precision', {
        name: 'capacity_kwp'
    })
    capacityKwp!: number;
    @Column('text', {
        name: 'meter'
    })
    meterAddress!: string;
    @Column('boolean', {
        default: true
    })
    approved!: boolean;
    @Column('jsonb')
    rule!: SellRule;
}
