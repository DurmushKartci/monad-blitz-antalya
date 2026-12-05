import { Column, Entity, Index, PrimaryColumn } from 'typeorm';
import type { BuyRule, ConnectionKind } from '../../../../../../packages/shared/src/types';
@Entity('connections')
export class ConnectionEntity {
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
    @Column('text')
    kind!: ConnectionKind;
    @Column('boolean', {
        default: true
    })
    approved!: boolean;
    @Column('jsonb')
    rule!: BuyRule;
}
