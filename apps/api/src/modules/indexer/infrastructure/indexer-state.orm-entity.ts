import { Column, Entity, PrimaryColumn } from 'typeorm';
@Entity('indexer_state')
export class IndexerStateEntity {
    @PrimaryColumn('text')
    id!: string;
    @Column('text', {
        name: 'last_block'
    })
    lastBlock!: string;
}
