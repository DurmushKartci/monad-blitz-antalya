import { Column, Entity, Index, PrimaryColumn } from 'typeorm';
import type { PublicUser, Reading, TxRef } from '../../../../../../packages/shared/src/types';
@Entity('certificates')
export class CertificateEntity {
    @Column('boolean', { name: 'simulated_history', default: false })
    simulated?: boolean;
    @PrimaryColumn('text')
    no!: string;
    @Column('jsonb')
    owner!: PublicUser;
    @Index()
    @Column('text', {
        name: 'market_id'
    })
    marketId!: string;
    @Column('text', {
        name: 'connection_id', nullable: true
    })
    connectionId!: string | null;
    @Column('double precision')
    wh!: number;
    @Column('text', {
        name: 'issued_at'
    })
    issuedAt!: string;
    @Column('jsonb', { nullable: true })
    tx!: TxRef | null;
    @Column('jsonb', {
        name: 'origin_readings', default: []
    })
    originReadings!: Reading[];
}
