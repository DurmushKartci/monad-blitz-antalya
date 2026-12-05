import { DataSource, EntityManager } from 'typeorm';
import { CertificateEntity, ConnectionEntity, EventEntity, MarketEntity, PanelEntity, ReadingEntity, SnapshotEntity, TradeEntity, UserEntity, WalletBudgetEntity } from '../../../shared/persistence/entities';
import { ProjectionStore, ProjectionTransaction } from '../domain/projection-store.port';
import { IndexerStateEntity } from './indexer-state.orm-entity.ts';
const tables = {
    User: UserEntity, Certificate: CertificateEntity, Panel: PanelEntity, Connection: ConnectionEntity, Event: EventEntity, Reading: ReadingEntity, WalletBudget: WalletBudgetEntity, Snapshot: SnapshotEntity, Market: MarketEntity, Trade: TradeEntity, IndexerState: IndexerStateEntity
};
export class TypeOrmProjectionStore implements ProjectionStore {
    constructor(private readonly db: DataSource) {
    }
    async cursor(id: string) {
        return (await this.db.getRepository(IndexerStateEntity).findOneBy({
            id
        }))?.lastBlock;
    }
    transaction(action: (tx: ProjectionTransaction) => Promise<void>) {
        return this.db.transaction(manager => action(this.adapter(manager)));
    }
    private adapter(manager: EntityManager): ProjectionTransaction {
        const table = (name: keyof typeof tables): any => tables[name];
        return {
            findOneBy: (name, where) => manager.findOneBy(table(name), where as any) as any,
            findOneByOrFail: (name, where) => manager.findOneByOrFail(table(name), where as any) as any,
            findBy: (name, where) => manager.findBy(table(name), where as any) as any,
            find: (name, options) => manager.find(table(name), options as any) as any,
            save: async (name, value) => {
                await manager.save(table(name), value as any);
            },
            upsert: async (name, value, keys) => {
                await manager.upsert(table(name), value as any, keys);
            },
            update: async (name, where, value) => {
                await manager.update(table(name), where, value as any);
            },
        };
    }
}
