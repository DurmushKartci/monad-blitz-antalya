import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { DataSource } from 'typeorm';
import { databaseOptions } from '../../src/shared/persistence/database.module';
import { TypeOrmPendingReadings } from '../../src/modules/simulator/infrastructure/typeorm-pending-readings';
import { TypeOrmSpendLedger } from '../../src/shared/chain/typeorm-spend-ledger';

describe('S-16 durable state (local test DB only)', () => {
    let db: DataSource;
    const sourceId = `gpd5-${randomUUID()}`, ledgerIds: string[] = [];
    beforeAll(async () => {
        process.env.DATABASE_URL = 'postgresql://localhost:5432/gunes_payi_test';
        db = await new DataSource(databaseOptions()).initialize();
    });
    afterAll(async () => {
        if (!db?.isInitialized) return;
        await db.query('DELETE FROM pending_readings WHERE "sourceId" = $1', [sourceId]);
        for (const id of ledgerIds) await db.query('DELETE FROM spend_ledger WHERE id = $1', [id]);
        await db.destroy();
    });
    it('keeps a fixed submitted payload across restart and carries new Wh into the next window', async () => {
        const pending = new TypeOrmPendingReadings(db);
        const row = { id: `pending:production:${sourceId}:10`, kind: 'production' as const, sourceId, marketId: 'synthetic', userId: 'synthetic', window: 10, wh: 100, state: 'pending' as const };
        await pending.append([row]); await pending.append([{ ...row, wh: 50 }]);
        const first = (await pending.batches(11)).find(r => r.sourceId === sourceId)!;
        expect(first.wh).toBe(150);
        await pending.append([{ ...row, id: `pending:production:${sourceId}:11`, window: 11, wh: 25 }]);
        const restarted = new TypeOrmPendingReadings(db);
        expect((await restarted.batches(11)).find(r => r.id === first.id)?.wh).toBe(150);
        await restarted.complete(first.id);
        expect((await restarted.batches(11)).filter(r => r.sourceId === sourceId)).toEqual([]);
        const next = (await restarted.batches(12)).find(r => r.sourceId === sourceId)!;
        expect(next.wh).toBe(25); expect(Number(next.window)).toBe(12);
    });
    it('charges unresolved reservations after restart, then replaces them with confirmed spend', async () => {
        const ledger = new TypeOrmSpendLedger(db), baseline = await ledger.summary();
        const limit = BigInt(baseline.lastHourWei) + 100n;
        const id = await ledger.reserve(100n, 'synthetic', limit); ledgerIds.push(id);
        const restarted = new TypeOrmSpendLedger(db);
        await expect(restarted.reserve(1n, 'synthetic', limit)).rejects.toMatchObject({ code: 'SPEND_LIMIT' });
        await restarted.confirm(id, 40n, 'synthetic', 'synthetic-hash');
        expect(BigInt((await restarted.summary()).totalWei)).toBe(BigInt(baseline.totalWei) + 40n);
        const next = await restarted.reserve(60n, 'synthetic', limit); ledgerIds.push(next);
    });
});
