import { Column, Entity, Index, PrimaryColumn } from 'typeorm';
import type { MonAmount, PublicUser, TxRef, UnitPrice } from '../../../../../../packages/shared/src/types';
@Entity('trades')
export class TradeEntity {
    @Column('boolean', { name: 'simulated_history', default: false })
    simulated?: boolean;
    @PrimaryColumn('text')
    id!: string;
    @Index()
    @Column('text', {
        name: 'market_id'
    })
    marketId!: string;
    @Column('jsonb')
    buyer!: PublicUser;
    @Column('double precision')
    wh!: number;
    @Column('jsonb', {
        name: 'unit_price'
    })
    unitPrice!: UnitPrice;
    @Column('jsonb')
    total!: MonAmount;
    @Column('boolean', {
        name: 'is_auto'
    })
    isAuto!: boolean;
    @Column('text')
    at!: string;
    @Column('jsonb', { nullable: true })
    tx!: TxRef | null;
    @Column('text', {
        name: 'connection_id', nullable: true
    })
    connectionId!: string | null;
}
