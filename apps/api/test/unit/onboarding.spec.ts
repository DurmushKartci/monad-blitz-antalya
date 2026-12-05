import { buildHistory, demoCapacity } from '../../src/modules/onboarding/domain/demo-history';
import { RegisterDemoUser } from '../../src/modules/onboarding/application/register-demo-user.usecase';
import { GetPriceHistory } from '../../src/modules/market/application/get-price-history.usecase';
import { RunDemo } from '../../src/modules/simulator/application/run-demo.usecase';
const user = { id: 'demo-user', name: 'Demo', walletAddress: '0x123' };
const market = { id: '3', chainId: '3', floor: { wei: '400000000000000', mon: 0.0004 }, cap: { wei: '3000000000000000', mon: 0.003 } } as any;
const panel = { id: '20', marketId: '3', userId: user.id, capacityKwp: 5, rule: { mode: 'auto', sellPercent: 70, minPrice: market.floor } } as any;
const connection = { id: '21', marketId: '3', userId: user.id, kind: 'home' } as any;
const now = new Date('2026-12-05T12:00:00Z');
describe('GPD10 demo onboarding', () => {
    it('generates a deterministic, coherent month with zero night production and one certificate per day', () => {
        const h = buildHistory(user, panel, connection, market, now);
        expect(h).toEqual(buildHistory(user, panel, connection, market, now));
        expect(h.readings).toHaveLength(30 * 96 * 2);
        expect(h.certificates).toHaveLength(30);
        const withPrivateProfile = buildHistory({ ...user, email: 'synthetic@example.invalid' } as any, panel, connection, market, now);
        expect(withPrivateProfile.trades[0].buyer).not.toHaveProperty('email');
        expect(withPrivateProfile.certificates[0].owner).not.toHaveProperty('email');
        expect(demoCapacity(user.id)).toBeGreaterThanOrEqual(3);
        expect(demoCapacity(user.id)).toBeLessThanOrEqual(8);
        for (const r of h.readings) {
            expect(r.tx).toBeNull(); expect(r.blockNumber).toBeNull(); expect(r.simulated).toBe(true);
            const hour = new Date(r.slot).getUTCHours();
            if (r.kind === 'production' && (hour < 6 || hour >= 20)) expect(r.wh).toBe(0);
        }
        for (const cert of h.certificates) {
            const date = cert.issuedAt.slice(0, 10);
            const consumption = h.readings.filter(r => r.kind === 'consumption' && r.slot.startsWith(date));
            expect(cert.wh).toBe(consumption.reduce((n, r) => n + r.wh, 0));
            expect(h.trades.filter(t => t.at.startsWith(date)).reduce((n, t) => n + t.wh, 0)).toBe(consumption.reduce((n, r) => n + r.shortfallWh, 0));
            expect(cert.tx).toBeNull(); expect(cert.simulated).toBe(true);
        }
        expect(buildHistory({ ...user, id: 'another' }, panel, connection, market, now).readings.map(r => r.wh)).not.toEqual(h.readings.map(r => r.wh));
    });
    function setup(status: 'success' | 'failed' = 'success') {
        const register = { execute: jest.fn(async () => ({ user, gasTopup: { status } })) } as any;
        const panels = { execute: jest.fn(async (_user: unknown, _input: unknown) => ({ panel })) }, connections = { execute: jest.fn(async (_user: unknown, _input: unknown) => ({ connection })) };
        const deposit = { execute: jest.fn(async () => ({})) } as any, history = { save: jest.fn(async () => {}) };
        const run = new RegisterDemoUser(register, { get: async () => market, list: async () => [market] } as any, panels as any, connections as any, deposit,
            { panels: async () => [{ ...panel, id: 'legacy', marketId: '1' }, panel], connections: async () => [{ ...connection, marketId: '1' }, connection] } as any, history, { now: () => now });
        return { run, register, panels, connections, deposit, history };
    }
    it('creates real assets and rules before history, and registration survives chain failure', async () => {
        const s = setup();
        expect((await s.run.execute({ email: 'a@b.c', name: 'Demo', password: 'synthetic' })).onboarding.status).toBe('success');
        expect(s.panels.execute.mock.calls[0][1]).toMatchObject({ marketId: '3', rule: { sellPercent: 70 } });
        expect(s.connections.execute.mock.calls[0][1]).toMatchObject({ name: 'Ev', kind: 'home', rule: { dailyBudget: { wei: '50000000000000000' } } });
        expect(s.deposit.execute).toHaveBeenCalled(); expect(s.history.save).toHaveBeenCalledTimes(1);
        s.panels.execute.mockRejectedValueOnce(new Error('synthetic chain failure'));
        expect((await s.run.execute({ email: 'a@b.c', name: 'Demo', password: 'synthetic' })).onboarding.status).toBe('failed');
    });
    it('skips unfunded accounts and backfills without chain calls', async () => {
        const s = setup('failed');
        expect((await s.run.execute({ email: 'a@b.c', name: 'Demo', password: 'synthetic' })).onboarding.status).toBe('skipped');
        expect(s.panels.execute).not.toHaveBeenCalled();
        await s.run.backfill(user);
        expect(s.history.save).toHaveBeenCalledTimes(1); expect(s.deposit.execute).not.toHaveBeenCalled(); expect(s.connections.execute).not.toHaveBeenCalled();
    });
});
describe('GPD10 demo clock history and load', () => {
    it('queries calendar demo days and keeps legacy unknown demo time null', async () => {
        const history = jest.fn(async () => [{ id: 's', marketId: '3', at: now.toISOString(), demoTime: '2026-12-08T04:00:00.000Z' }]);
        const repo = { history } as any, demo = { snapshot: () => ({ demoTime: '2026-12-08T09:00:00.000Z' }) } as any;
        const usecase = new GetPriceHistory({ get: async () => market } as any, repo, { now: () => now }, demo);
        expect((await usecase.execute('3', 'demoDay')).points[0].demoTime).toBe('2026-12-08T04:00:00.000Z');
        expect(history).toHaveBeenCalledWith('3', expect.any(String), { since: '2026-12-08T00:00:00.000Z', until: '2026-12-08T09:00:00.000Z' });
        history.mockResolvedValueOnce([{ id: 'old' } as any]);
        expect((await usecase.execute('3')).points[0].demoTime).toBeNull();
        await expect(usecase.execute('3', 'week')).rejects.toMatchObject({ code: 'INVALID_RANGE' });
    });
    it('covers a market shortfall before starting the next market settlement', async () => {
        const order: string[] = [];
        const batches = ['3', '5'].map(id => ({ id, kind: 'consumption', sourceId: id, marketId: id, window: 1, wh: 100 }));
        const run = new RunDemo({ running: true } as any, { batches: async () => batches, complete: async () => {} } as any,
            {} as any, { list: async () => [{ id: '3' }, { id: '5' }] } as any,
            { send: async (_role: string, _name: string, args: any[]) => { order.push(`meter:${args[0]}`); } } as any,
            { execute: async (_failure: unknown, id: string) => { order.push(`auto:${id}`); } } as any, {} as any);
        await run.settle();
        expect(order).toEqual(['meter:3', 'auto:3', 'meter:5', 'auto:5']);
    });
    it('automatically increases consumption when a panel is added and persists demo time', async () => {
        const rows: any[] = [], project = jest.fn(async (_rows: any[]) => {});
        let panels = [panel], slot = 1;
        const clock = { running: true, snapshot: () => ({ slot: slot++, demoTime: '2026-12-05T13:00:00.000Z' }) } as any;
        const run = new RunDemo(clock, { append: async (r: any[]) => { rows.push(r); }, list: async () => [], project } as any,
            { panels: async () => panels, connections: async () => [connection] } as any,
            { list: async () => [{ ...market, supplyWh: 0, currentPrice: market.cap, refPrice: market.floor, refSupplyWh: 1000 }] } as any,
            {} as any, {} as any, { publish: () => {} } as any);
        await run.tick(); panels = [panel, { ...panel, id: '22' }]; await run.tick();
        const consumption = rows.map(r => r.find((v: any) => v.kind === 'consumption').wh);
        expect(consumption[1]).toBeCloseTo(2 * consumption[0], -1);
        expect(project.mock.calls[0][0][0].demoTime).toBe('2026-12-05T13:00:00.000Z');
    });
});
