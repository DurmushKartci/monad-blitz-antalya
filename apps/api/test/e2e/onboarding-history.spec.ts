import 'reflect-metadata';
import { TypeOrmAccountRepository } from '../../src/modules/account/infrastructure/typeorm-account.repository';
import { GetUserAccount } from '../../src/modules/account/application/get-user-account.usecase';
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
    it('returns 96 slots, 30 daily totals, 50 trades and 30 certificates without simulated tx fields', async () => {
        const repo = new TypeOrmAccountRepository(db);
        const timed = async <T>(name: string, read: () => Promise<T>): Promise<T> => {
            const start = performance.now(); const value = await read();
            console.log(`[account.db fixture: 5760 readings/30 days] ${name}: ${(performance.now() - start).toFixed(1)}ms`);
            return value;
        };
        const [readings, trades, certificates, daily] = await Promise.all([
            timed('readings', () => repo.readings([panel.id], [conn.id])), timed('trades', () => repo.trades(user.id)),
            timed('certificates', () => repo.certificates(user.id)), timed('dailySummaries', () => repo.dailySummaries(user.id, [panel.id], [conn.id]))
        ]);
        expect(new Set(readings.map(r => r.slot)).size).toBe(96);
        expect(readings).toHaveLength(192); expect(trades).toHaveLength(50); expect(certificates).toHaveLength(30);
        expect(daily).toHaveLength(30);
        const h = buildHistory(user, panel, conn, market, new Date('2026-12-05'));
        for (const d of daily) {
            expect(d.productionKwh).toBe(h.readings.filter(r => r.kind === 'production' && r.slot.startsWith(d.date)).reduce((n,r) => n+r.wh,0)/1000);
            expect(d.consumptionKwh).toBe(h.readings.filter(r => r.kind === 'consumption' && r.slot.startsWith(d.date)).reduce((n,r) => n+r.wh,0)/1000);
            expect(d.boughtKwh).toBe(h.trades.filter(r => r.at.startsWith(d.date)).reduce((n,r) => n+r.wh,0)/1000);
            expect(d.certificateCount).toBe(1); expect(d.simulated).toBe(true);
        }
        const account = new GetUserAccount(repo, { panels: async () => [panel], connections: async () => [conn] } as any,
            { list: async () => [] } as any, {} as any, {} as any);
        const response = await account.execute(user.id, { id: user.id, name: user.name, wallet: user.walletAddress, email: 'synthetic@example.invalid', createdAt: new Date('2026-12-05') } as any);
        expect(response.readings).toEqual([]); expect(response.recentTrades).toEqual([]); expect(response.certificates).toEqual([]);
        expect(response.simulatedHistory!.readings).toHaveLength(192);
        for (const r of [...response.simulatedHistory!.readings, ...response.simulatedHistory!.recentTrades, ...response.simulatedHistory!.certificates]) {
            expect(r.simulated).toBe(true); expect(r).not.toHaveProperty('tx'); expect(r).not.toHaveProperty('blockNumber');
        }
        expect(Buffer.byteLength(JSON.stringify(response))).toBeLessThan(100000);
    });
    it('rolls back readings when a later bulk insert fails', async () => {
        const h = buildHistory({ ...user, id: `bad:${user.id}` }, { ...panel, id: `bad:${panel.id}` }, conn, market, new Date('2026-12-05'));
        h.trades[0].at = null as any;
        await expect(new TypeOrmHistoryStore(db).save(`bad:${user.id}`, h)).rejects.toThrow();
        expect(await db.getRepository(ReadingEntity).countBy({ sourceId: `bad:${panel.id}` })).toBe(0);
    });
});
