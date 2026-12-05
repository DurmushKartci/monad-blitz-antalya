import { GetUserAccount } from '../../src/modules/account/application/get-user-account.usecase';

const user = { id: 'u', wallet: '0x123', createdAt: new Date() } as any;
function setup(balance: any, share: any) {
    const repo = { readings: async () => [], trades: async () => [], certificates: async () => [], dailySummaries: async () => [] };
    const markets = ['1', '2', '3', '4'].map(id => ({ id, chainId: id }));
    return new GetUserAccount(repo as any, {
        panels: async () => [{ marketId: '1' }], connections: async () => [{ marketId: '2' }]
    } as any, { list: async () => markets } as any, { execute: balance }, { execute: share });
}
describe('account chain latency', () => {
    const original = process.env.DEMO_MARKET_IDS;
    beforeEach(() => { process.env.DEMO_MARKET_IDS = '3'; });
    afterEach(() => {
        jest.useRealTimers();
        if (original === undefined) delete process.env.DEMO_MARKET_IDS;
        else process.env.DEMO_MARKET_IDS = original;
    });
    it('returns in <3.5s with both chain readers delayed 10s and marks missing data stale', async () => {
        const timers: ReturnType<typeof setTimeout>[] = [];
        const delayed = jest.fn(() => new Promise<any>(resolve => timers.push(setTimeout(() => resolve({}), 10_000)))) as any;
        try {
            const account = setup(delayed, delayed), start = performance.now();
            const response = await account.execute(user.id, user);
            expect(performance.now() - start).toBeLessThan(3500);
            expect(response).toMatchObject({ balances: [], poolShares: [], stale: true });
            expect(delayed).toHaveBeenCalledTimes(6);
            expect(delayed.mock.calls.some((args: any[]) => args[1]?.id === '4' || args[2] === '4')).toBe(false);
        } finally { timers.forEach(clearTimeout); }
    });
    it('caches for 15s, coalesces refreshes, and retains last good values on timeout or rejection', async () => {
        jest.useFakeTimers();
        const balance = jest.fn(async (_u: any, m: any) => ({ marketId: m.id, wh: 42 }));
        const share = jest.fn(async (_id: string, _wallet: any, marketId: string) => ({ marketId, shares: '7' })) as any;
        const account = setup(balance, share);
        const first = await account.execute(user.id, user);
        expect(first.stale).toBe(false); expect(first.balances).toHaveLength(3);
        await account.execute(user.id, user);
        expect(balance).toHaveBeenCalledTimes(3); expect(share).toHaveBeenCalledTimes(3);
        await jest.advanceTimersByTimeAsync(15_001);
        balance.mockImplementation(async () => { throw new Error('RPC unavailable'); });
        share.mockImplementation(() => new Promise(resolve => setTimeout(() => resolve({ marketId: 'late', shares: '9' }), 10_000)));
        const refresh = account.execute(user.id, user), concurrent = account.execute(user.id, user);
        await jest.advanceTimersByTimeAsync(2500);
        const response = await refresh;
        expect(response).toMatchObject({ balances: first.balances, poolShares: first.poolShares, stale: true });
        expect((await concurrent).stale).toBe(true); expect(share).toHaveBeenCalledTimes(6);
        await jest.advanceTimersByTimeAsync(7500);
        expect((await account.execute(user.id, user)).poolShares[0].shares).toBe('9');
    });
});
