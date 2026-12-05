import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { DataSource } from 'typeorm';
import { databaseOptions } from '../../src/shared/persistence/database.module';
import { buildHistory } from '../../src/modules/onboarding/domain/demo-history';
import { TypeOrmHistoryStore } from '../../src/modules/onboarding/infrastructure/typeorm-history.store';
import { ReadingEntity, TradeEntity, CertificateEntity } from '../../src/shared/persistence/entities';
describe('GPD10 history persistence (local test DB)', () => {
    let db: DataSource;
    const user = { id: randomUUID(), name: 'Synthetic', walletAddress: '0x' + '1'.repeat(40) };
    const panel = { id: `synthetic-panel:${user.id}`, capacityKwp: 5 } as any;
    const conn = { id: `synthetic-connection:${user.id}` } as any;
    const market = { id: 'synthetic', floor: { wei: '400000000000000' }, cap: { wei: '3000000000000000' } } as any;
    beforeAll(async () => {
        process.env.DATABASE_URL = 'postgresql://localhost:5432/gunes_payi_test';
        db = await new DataSource(databaseOptions()).initialize();
    });
    afterAll(async () => {
        if (!db?.isInitialized) return;
        await db.getRepository(ReadingEntity).delete({ sourceId: panel.id });
        await db.getRepository(ReadingEntity).delete({ sourceId: conn.id });
        await db.getRepository(TradeEntity).delete({ connectionId: conn.id });
        await db.getRepository(CertificateEntity).delete({ connectionId: conn.id });
        await db.destroy();
    });
    it('inserts a full month atomically under 2 seconds and keeps reruns idempotent', async () => {
        const store = new TypeOrmHistoryStore(db), h = buildHistory(user, panel, conn, market, new Date('2026-12-05'));
        const start = Date.now(); await store.save(user.id, h);
        expect(Date.now() - start).toBeLessThan(2000);
        await store.save(user.id, h);
        await store.save(user.id, buildHistory(user, panel, conn, market, new Date('2026-12-07')));
        expect(await db.getRepository(ReadingEntity).countBy({ sourceId: panel.id })).toBe(2880);
        expect(await db.getRepository(CertificateEntity).countBy({ connectionId: conn.id })).toBe(30);
        expect(await db.getRepository(ReadingEntity).findOneByOrFail({ id: h.readings[0].id })).toMatchObject({ simulated: true, tx: null, blockNumber: null });
    });
    it('rolls back readings when a later bulk insert fails', async () => {
        const h = buildHistory({ ...user, id: `bad:${user.id}` }, { ...panel, id: `bad:${panel.id}` }, conn, market, new Date('2026-12-05'));
        h.trades[0].at = null as any;
        await expect(new TypeOrmHistoryStore(db).save(`bad:${user.id}`, h)).rejects.toThrow();
        expect(await db.getRepository(ReadingEntity).countBy({ sourceId: `bad:${panel.id}` })).toBe(0);
    });
});
