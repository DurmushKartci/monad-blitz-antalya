import { DataSource } from 'typeorm';
import { ReadingEntity, TradeEntity, CertificateEntity } from '../../../shared/persistence/entities';
import { DemoHistory, HistoryStore } from '../domain/history.port';
export class TypeOrmHistoryStore implements HistoryStore {
    constructor(private readonly db: DataSource) {}
    async save(userId: string, history: DemoHistory) {
        await this.db.transaction(async manager => {
            await manager.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`demo-history:${userId}`]);
            if (await manager.getRepository(CertificateEntity).existsBy({ no: history.certificates[0].no })) return;
            // Repeated backfills preserve the originally generated month, even on a later date.
            if (await manager.getRepository(CertificateEntity).createQueryBuilder('c').where("c.owner ->> 'id' = :userId AND c.simulated_history = true", { userId }).getExists()) return;
            for (const [entity, rows] of [[ReadingEntity, history.readings], [TradeEntity, history.trades], [CertificateEntity, history.certificates]] as const)
                for (let offset = 0; offset < rows.length; offset += 500)
                    await manager.createQueryBuilder().insert().into(entity).values(rows.slice(offset, offset + 500)).execute();
        });
    }
}
