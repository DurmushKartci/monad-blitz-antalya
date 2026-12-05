import { Column, Entity, Index, PrimaryColumn } from 'typeorm';
import type { MonAmount, PublicUser, TxRef, UnitPrice } from '../../../../../../packages/shared/src/types';
@Entity('trades')
export class TradeEntity {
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
    @Column('jsonb')
    tx!: TxRef;
    @Column('text', {
        name: 'connection_id', nullable: true
    })
    connectionId!: string | null;
}
