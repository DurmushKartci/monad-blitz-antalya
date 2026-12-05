import { Column, Entity, PrimaryColumn } from 'typeorm';
import type { MarketKind, PublicUser, UnitPrice } from '../../../../../../packages/shared/src/types';
@Entity('markets')
export class MarketEntity {
    @PrimaryColumn('text')
    id!: string;
    @Column('text', {
        name: 'chain_id', unique: true
    })
    chainId!: string;
    @Column('text')
    name!: string;
    @Column('text')
    kind!: MarketKind;
    @Column('jsonb')
    manager!: PublicUser;
    @Column('jsonb', {
        name: 'ref_price'
    })
    refPrice!: UnitPrice;
    @Column('double precision', {
        name: 'ref_supply'
    })
    refSupplyWh!: number;
    @Column('jsonb')
    floor!: UnitPrice;
    @Column('jsonb')
    cap!: UnitPrice;
    @Column('double precision', {
        name: 'supply_wh', default: 0
    })
    supplyWh!: number;
    @Column('jsonb', {
        name: 'current_price'
    })
    currentPrice!: UnitPrice;
    @Column('jsonb', { nullable: true })
    projectedPrice?: UnitPrice;
    @Column('double precision', { nullable: true })
    projectedSupplyWh?: number;
    @Column('text', {
        name: 'updated_at'
    })
    updatedAt!: string;
}
