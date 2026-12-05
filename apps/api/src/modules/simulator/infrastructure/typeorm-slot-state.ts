import { DataSource } from 'typeorm';
import { IndexerStateEntity } from '../../../shared/persistence/entities';
import { SlotState } from '../domain/slot-state.port';
export class TypeOrmSlotState implements SlotState {
    constructor(private readonly db: DataSource) {
    }
    async load() {
        return (await this.db.getRepository(IndexerStateEntity).findOneBy({
            id: 'simulator_slot'
        }))?.lastBlock;
    }
    async save(slot: string) {
        await this.db.getRepository(IndexerStateEntity).save({
            id: 'simulator_slot', lastBlock: slot
        });
    }
}
