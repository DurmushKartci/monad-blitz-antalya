import type { PoolShare } from '../../../../../../packages/shared/src/types';
import { Address, ChainGateway } from '../../../shared/chain/chain-gateway.port';
import { amount } from '../../../shared/kernel/units';
export class GetPoolShare {
    constructor(private readonly chain: ChainGateway) {
    }
    async execute(userId: string, wallet: Address, marketId: string, block?: bigint): Promise<PoolShare> {
        const id = BigInt(marketId);
        const [position, pool, claimable] = await Promise.all([
            this.chain.read('positions', [id, wallet], block), this.chain.read('pools', [id], block), this.chain.read('claimable', [id, wallet], block),
        ]) as [
            readonly bigint[],
            readonly bigint[],
            bigint
        ];
        const [posEpoch, shares] = position, [, totalShares, poolEpoch] = pool;
        return {
            userId, marketId, shares: String(posEpoch === poolEpoch ? shares : 0n), totalShares: String(totalShares), claimableIncome: amount(claimable)
        };
    }
}
