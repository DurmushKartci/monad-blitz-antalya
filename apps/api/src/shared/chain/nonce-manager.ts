import type { Address } from './chain-gateway.port';
export class NonceManager {
    constructor(private readonly client: {
        getTransactionCount(input: {
            address: Address;
            blockTag: 'pending';
        }): Promise<number>;
    }) {
    }
    private queues = new Map<string, Promise<unknown>>();
    // Local nonces: load-balanced Monad RPC nodes can lag on the pending count right after a receipt.
    private nonces = new Map<string, number>();
    async nonce(address: Address): Promise<number> {
        const chain = await this.client.getTransactionCount({
            address, blockTag: 'pending'
        });
        const next = Math.max(chain, this.nonces.get(address) ?? 0);
        this.nonces.set(address, next + 1);
        return next;
    }
    resetNonce(address: Address) {
        this.nonces.delete(address);
    }
    async sequential<T>(address: string, action: () => Promise<T>): Promise<T> {
        const previous = this.queues.get(address) || Promise.resolve();
        const next = previous.catch(() => undefined).then(action);
        this.queues.set(address, next);
        try {
            return await next;
        }
        finally {
            if (this.queues.get(address) === next)
                this.queues.delete(address);
        }
    }
}
