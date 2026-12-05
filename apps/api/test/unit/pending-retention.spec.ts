import { TypeOrmPendingReadings } from '../../src/modules/simulator/infrastructure/typeorm-pending-readings';
import { PendingReading } from '../../src/modules/simulator/domain/pending-readings.port';
import { StartDemo } from '../../src/modules/clock/application/start-demo.usecase';
import { DemoClock } from '../../src/modules/clock/domain/demo-clock';

function storage() {
    const row = (id: string, window: number, state: PendingReading['state'] = 'pending'): PendingReading =>
        ({ id, window, state, kind: 'production', sourceId: id, marketId: '3', userId: 'synthetic', wh: 100 });
    const rows = [row('old', 7), row('retry-old', 7, 'batch'), row('boundary', 8), row('recent', 9), row('current', 10), row('confirmed', 7, 'done')];
    let params: any;
    const builder: any = { where: jest.fn((_sql, values) => { params = values; return builder; }),
        getMany: async () => rows.filter(r => r.state === params.state && r.window < params.window && r.window >= params.oldestWindow) };
    const repo = {
        update: jest.fn(async (criteria, changes) => { for (const r of rows) if (criteria.state.value.includes(r.state) && r.window < criteria.window.value) Object.assign(r, changes); }),
        createQueryBuilder: () => builder,
        existsBy: async ({ id }: any) => rows.some(r => r.id === id),
        insert: async (r: PendingReading) => { rows.push(r); },
        delete: async (ids: string[]) => { for (const id of ids) rows.splice(rows.findIndex(r => r.id === id), 1); },
        find: async () => rows.filter(r => r.state === 'batch')
    };
    const manager = { query: jest.fn(), getRepository: () => repo };
    const db = { transaction: async (work: any) => work(manager) } as any;
    return { rows, repo, builder, db };
}

describe('GPD10 pending retention', () => {
    it('expires stale pending and retry batches and sends only the last two completed windows', async () => {
        const f = storage(), pending = new TypeOrmPendingReadings(f.db);
        const batches = await pending.batches(10);
        expect(batches.map(r => r.sourceId).sort()).toEqual(['boundary', 'recent']);
        expect(f.rows.find(r => r.id === 'old')?.state).toBe('expired');
        expect(f.rows.find(r => r.id === 'retry-old')?.state).toBe('expired');
        expect(f.rows.find(r => r.id === 'confirmed')?.state).toBe('done');
        expect(f.rows.find(r => r.id === 'current')?.state).toBe('pending');
        expect(f.builder.where).toHaveBeenCalledWith(expect.stringContaining('p.window >= :oldestWindow'), { state: 'pending', window: 10, oldestWindow: 8 });
    });
    it('expires old readings before starting the demo and leaves the current window intact', async () => {
        const f = storage(), pending = new TypeOrmPendingReadings(f.db), clock = new DemoClock();
        const cleanup = jest.fn(async () => { expect(clock.running).toBe(false); await pending.expireBefore(10); });
        const start = new StartDemo(clock, cleanup);
        expect((await start.execute()).running).toBe(true);
        expect(f.rows.filter(r => ['old', 'retry-old', 'boundary', 'recent'].includes(r.id)).every(r => r.state === 'expired')).toBe(true);
        expect(f.rows.find(r => r.id === 'current')?.state).toBe('pending');
        expect(f.rows.find(r => r.id === 'confirmed')?.state).toBe('done');
        await start.execute(); expect(cleanup).toHaveBeenCalledTimes(1);
    });
    it('honors a custom retention limit and rejects invalid limits', async () => {
        const f = storage();
        expect((await new TypeOrmPendingReadings(f.db, 1).batches(10)).map(r => r.sourceId)).toEqual(['recent']);
        for (const n of [0, -1, 1.5, NaN]) expect(() => new TypeOrmPendingReadings(f.db, n)).toThrow('PENDING_MAX_WINDOWS');
    });
    it('keeps the demo stopped if expiration fails', async () => {
        const clock = new DemoClock();
        await expect(new StartDemo(clock, async () => { throw new Error('DB unavailable'); }).execute()).rejects.toThrow('DB unavailable');
        expect(clock.running).toBe(false);
    });
});
