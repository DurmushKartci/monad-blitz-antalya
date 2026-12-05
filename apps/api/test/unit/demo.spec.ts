import { SystemWriter } from '../../src/modules/simulator/application/system-writer';
import { DemoClock } from '../../src/modules/clock/domain/demo-clock';
import { RunDemo } from '../../src/modules/simulator/application/run-demo.usecase';
import { PendingReading } from '../../src/modules/simulator/domain/pending-readings.port';
import { AdminTokenGuard } from '../../src/modules/clock/presentation/admin-token.guard';
import { SpendGuard } from '../../src/shared/chain/spend-guard';
import { DomainError } from '../../src/shared/kernel/errors';
import { RegisterController } from '../../src/modules/onboarding/presentation/register.controller';

describe('S-16 clock and settlement', () => {
    it('advances one 15-minute slot per second, crosses midnight and freezes while stopped', () => {
        let now = Date.parse('2026-12-05T07:00:00Z');
        const clock = new DemoClock(1, 30, () => now);
        expect(clock.snapshot().running).toBe(false);
        clock.start(); now += 1000;
        expect(clock.snapshot()).toMatchObject({ slot: 1, demoTime: '2026-12-05T07:15:00.000Z', dayIndex: 0 });
        now += 67000;
        expect(clock.snapshot()).toMatchObject({ slot: 68, demoTime: '2026-12-06T00:00:00.000Z', dayIndex: 1 });
        clock.stop(); now += 90000; expect(clock.snapshot().slot).toBe(68);
        clock.start(); now += 2000; expect(clock.snapshot().slot).toBe(70);
        expect(() => new DemoClock(0)).toThrow();
    });
    function setup(writerOverride?: any) {
        let now = 300000;
        const clock = new DemoClock(1, 30, () => now); clock.start();
        let rows: PendingReading[] = [ { id: 'batch:production:1:10', kind: 'production', sourceId: '1', marketId: '1', userId: 'new-user', window: 10, wh: 100, state: 'batch' } ];
        const pending = { expireBefore: jest.fn(async () => {}), append: jest.fn(async (added: PendingReading[]) => { rows.push(...added); }), list: async () => rows.filter(r => r.state !== 'done'),
            batches: jest.fn(async () => rows.filter(r => r.state === 'batch')), complete: jest.fn(async (id: string) => { rows.find(r => r.id === id)!.state = 'done'; }), project: jest.fn(async () => {}) };
        const writer = writerOverride || { sent: 0, gasWei: 0n, send: jest.fn(async () => ({} as any)) };
        const automation = { execute: jest.fn(async () => {}) };
        const assets = { panels: async () => [{ id: '22', chainId: '22', userId: 'not-seeded', marketId: '1', capacityKwp: 6, rule: { mode: 'auto', sellPercent: 80, minPrice: { wei: '0', mon: 0 } } }], connections: async () => [{ id: '23', chainId: '23', userId: 'not-seeded', marketId: '1', kind: 'home' }] } as any;
        const market = { id: '1', supplyWh: 1000, currentPrice: { wei: '1000000000000000', mon: 0.001 }, refPrice: { wei: '1000000000000000', mon: 0.001 }, refSupplyWh: 1000, floor: { mon: 0.0001 }, cap: { mon: 0.003 } };
        const bus = { publish: jest.fn(), subscribe: jest.fn(), close: jest.fn() };
        const runner = new RunDemo(clock, pending, assets, { list: async () => [market] } as any, writer, automation, bus, 30, () => now);
        return { clock, pending, writer, automation, runner, bus, advance: () => { now += 30000; } };
    }
    it('sends each window once and acknowledges DuplicateReading without losing the payload', async () => {
        const f = setup();
        f.writer.send.mockRejectedValueOnce(new DomainError('DUPLICATE_SLOT', 'DuplicateReading'));
        await f.runner.settle(); await f.runner.settle(); f.advance(); await f.runner.settle();
        expect(f.writer.send).toHaveBeenCalledTimes(1);
        expect(f.writer.send).toHaveBeenCalledWith('METER', 'recordProduction', [1n, 10n, 100n]);
        expect(f.pending.complete).toHaveBeenCalledWith('batch:production:1:10');
    });
    it('acknowledges a duplicate from a fake ChainGateway and never resends the same window', async () => {
        const chain = { systemWrite: jest.fn(async () => { throw new DomainError('DUPLICATE_SLOT', 'DuplicateReading'); }), getTransactionGas: jest.fn() };
        const writer = new SystemWriter(chain as any, { syncTo: jest.fn() } as any);
        const f = setup(writer);
        await f.runner.settle(); await f.runner.settle();
        expect(chain.systemWrite).toHaveBeenCalledTimes(1);
        expect(f.pending.complete).toHaveBeenCalledWith('batch:production:1:10');
    });
    it('retains failed batches for the next window, serializes overlapping settlement and gates stopped demos', async () => {
        const f = setup(); f.writer.send.mockRejectedValueOnce(new Error('RPC'));
        await Promise.all([f.runner.settle(), f.runner.settle()]);
        expect(f.writer.send).toHaveBeenCalledTimes(1); expect(f.pending.complete).not.toHaveBeenCalled();
        f.advance(); await f.runner.settle(); expect(f.writer.send).toHaveBeenCalledTimes(2);
        f.clock.stop(); f.advance(); await f.runner.settle(); await f.runner.tick();
        expect(f.writer.send).toHaveBeenCalledTimes(2); expect(f.pending.append).not.toHaveBeenCalled();
    });
    it('ticks all registered assets outside seed users and emits separate projected/chain prices', async () => {
        const f = setup(); await f.runner.tick(); await f.runner.tick();
        expect(f.pending.append).toHaveBeenCalledTimes(1);
        expect(f.pending.append.mock.calls[0][0]).toEqual(expect.arrayContaining([
            expect.objectContaining({ sourceId: '22', userId: 'not-seeded', kind: 'production' }),
            expect.objectContaining({ sourceId: '23', kind: 'consumption' })
        ]));
        expect(f.writer.send).not.toHaveBeenCalled();
        expect(f.bus.publish).toHaveBeenCalledWith(expect.objectContaining({ type: 'tick', data: expect.objectContaining({ markets: [expect.objectContaining({ chainSupplyWh: 1000, projectedSupplyWh: expect.any(Number) })] }) }));
    });
    it('stops demo on durable hourly limit and does not authorize a send', async () => {
        const clock = new DemoClock(); clock.start();
        const ledger = { reserve: jest.fn(async () => { throw new DomainError('SPEND_LIMIT', 'limit'); }), confirm: jest.fn(), summary: jest.fn() };
        const guard = new SpendGuard(3n, ledger, () => clock.stop());
        await expect(guard.authorize(4n, 1n, 0n, 'gasFunding')).rejects.toMatchObject({ code: 'SPEND_LIMIT' });
        expect(clock.running).toBe(false); expect(ledger.confirm).not.toHaveBeenCalled();
    });
    it('disables admin routes without token and accepts only exact header', () => {
        const guard = new AdminTokenGuard(), previous = process.env.ADMIN_TOKEN;
        const ctx = (token?: string) => ({ switchToHttp: () => ({ getRequest: () => ({ headers: { 'x-admin-token': token } }) }) }) as any;
        delete process.env.ADMIN_TOKEN; expect(() => guard.canActivate(ctx())).toThrow();
        process.env.ADMIN_TOKEN = 'synthetic-admin';
        expect(() => guard.canActivate(ctx('wrong'))).toThrow();
        expect(guard.canActivate(ctx('synthetic-admin'))).toBe(true);
        if (previous === undefined) delete process.env.ADMIN_TOKEN; else process.env.ADMIN_TOKEN = previous;
    });
    it('allows at most five registrations per IP per minute before calling the use case', () => {
        const register = { execute: jest.fn() }, controller = new RegisterController(register as any);
        const input = { email: 'synthetic@example.invalid', name: 'Test', password: 'synthetic' };
        const req = { ip: '127.0.0.10', socket: {} };
        for (let i = 0; i < 5; i++) controller.register(input, req);
        expect(() => controller.register(input, req)).toThrow();
        expect(register.execute).toHaveBeenCalledTimes(5);
        controller.register(input, { ip: '127.0.0.11', socket: {} }); expect(register.execute).toHaveBeenCalledTimes(6);
    });
});
