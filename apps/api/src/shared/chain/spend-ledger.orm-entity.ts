import { Column, Entity, PrimaryColumn } from 'typeorm';
@Entity('spend_ledger')
export class SpendLedgerEntity {
    @PrimaryColumn('text') id!: string;
    @Column('timestamptz') at!: Date;
    @Column('text') category!: string;
    @Column('numeric', { precision: 78, scale: 0 }) wei!: string;
    @Column('text', { nullable: true }) hash!: string | null;
}
