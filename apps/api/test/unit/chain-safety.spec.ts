import { NonceManager } from '../../src/shared/chain/nonce-manager';
import { SpendGuard } from '../../src/shared/chain/spend-guard';
const address = `0x${'12'.repeat(20)}` as const;
describe('Signer and testnet spending limits', () => {
    it('serializes a signer and advances past a stale RPC pending nonce', async () => {
        const manager = new NonceManager({
            getTransactionCount: async () => 7
        });
        const order: number[] = [];
        const results = await Promise.all([1, 2, 3].map(value => manager.sequential(address, async () => {
            order.push(value);
            return manager.nonce(address);
        })));
        expect(results).toEqual([7, 8, 9]);
        expect(order).toEqual([1, 2, 3]);
        manager.resetNonce(address);
        expect(await manager.nonce(address)).toBe(7);
    });
    it('continues a signer queue after rejection', async () => {
        const manager = new NonceManager({
            getTransactionCount: async () => 0
        });
        const failed = manager.sequential(address, async () => {
            throw new Error('synthetic');
        });
        const next = manager.sequential(address, async () => 42);
        await expect(failed).rejects.toThrow('synthetic');
        await expect(next).resolves.toBe(42);
    });
    it('reserves maximum gas and value before sending, settles confirmed charges, retains unknown reservations', () => {
        const guard = new SpendGuard(1000n);
        const reservation = guard.reserve(100n, 5n, 100n);
        expect(() => guard.reserve(100n, 5n, 0n)).toThrow(expect.objectContaining({
            code: 'SPEND_LIMIT'
        }));
        guard.confirm(reservation, address, 'synthetic', 100n, 2n, 100n);
        expect(guard.transactions).toEqual([{
                hash: address, kind: 'synthetic', gasWei: '200', valueWei: '100'
            }]);
        expect(guard.reserve(100n, 5n, 0n)).toBe(500n);
        expect(() => guard.reserve(201n, 1n, 0n)).toThrow(expect.objectContaining({
            code: 'SPEND_LIMIT'
        }));
    });
});
