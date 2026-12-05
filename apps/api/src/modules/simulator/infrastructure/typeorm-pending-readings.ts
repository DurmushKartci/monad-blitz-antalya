import { DataSource, In, LessThan } from 'typeorm';
import { MarketEntity, SnapshotEntity } from '../../../shared/persistence/entities';
import { PendingReading, PendingReadings } from '../domain/pending-readings.port';
import { PendingReadingEntity } from './pending-reading.orm-entity';
export class TypeOrmPendingReadings implements PendingReadings {
    constructor(private readonly db: DataSource, private readonly maxWindows = 2) {
        if (!Number.isSafeInteger(maxWindows) || maxWindows < 1) throw new Error('PENDING_MAX_WINDOWS pozitif tam sayı olmalı.');
    }
    async expireBefore(window: number) {
        await this.db.transaction(async manager => {
            await manager.query('SELECT pg_advisory_xact_lock(716053)');
            await manager.getRepository(PendingReadingEntity).update(
                { state: In(['pending', 'batch']), window: LessThan(window) }, { state: 'expired' });
        });
    }
    async append(rows: PendingReading[]) {
        await this.db.transaction(async manager => {
            for (const row of rows) await manager.createQueryBuilder().insert().into(PendingReadingEntity).values(row)
                .onConflict('("id") DO UPDATE SET "wh" = "pending_readings"."wh" + EXCLUDED."wh"').execute();
        });
    }
    list() { return this.db.getRepository(PendingReadingEntity).findBy({ state: In(['pending', 'batch']) }); }
    async batches(window: number) {
        return this.db.transaction(async manager => {
            await manager.query('SELECT pg_advisory_xact_lock(716053)');
            const repo = manager.getRepository(PendingReadingEntity);
            const oldestWindow = window - this.maxWindows;
            await repo.update({ state: In(['pending', 'batch']), window: LessThan(oldestWindow) }, { state: 'expired' });
            const rows = await repo.createQueryBuilder('p').where('p.state = :state AND p.window < :window AND p.window >= :oldestWindow', { state: 'pending', window, oldestWindow }).getMany();
            const groups = new Map<string, PendingReading>();
            for (const row of rows) {
                const id = `batch:${row.kind}:${row.sourceId}:${window}`;
                const batch = groups.get(id) || { ...row, id, window, wh: 0, state: 'batch' as const };
                batch.wh += row.wh; groups.set(id, batch);
            }
            for (const batch of groups.values()) {
                // A completed/sent payload must never be enlarged on a retry of the same window.
                if (await repo.existsBy({ id: batch.id })) continue;
                await repo.insert(batch);
                await repo.delete(rows.filter(r => r.kind === batch.kind && r.sourceId === batch.sourceId).map(r => r.id));
            }
            return repo.find({ where: { state: 'batch' }, order: { window: 'ASC', kind: 'DESC', sourceId: 'ASC' } });
        });
    }
    async complete(id: string) { await this.db.getRepository(PendingReadingEntity).update({ id }, { state: 'done' }); }
    async project(markets: { id: string; supplyWh: number; demoTime?: string; price: { wei: string; mon: number }; at: string }[]) {
        await this.db.transaction(async manager => {
            for (const market of markets) {
                await manager.getRepository(MarketEntity).update({ id: market.id }, { projectedPrice: market.price, projectedSupplyWh: market.supplyWh });
                await manager.getRepository(SnapshotEntity).save({ id: `projected:${market.id}:${market.at}`, marketId: market.id, at: market.at, supplyWh: market.supplyWh, price: market.price, demoTime: market.demoTime, projected: true });
            }
        });
    }
}
