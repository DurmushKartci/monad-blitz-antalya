import { ChainGateway } from '../../../shared/chain/chain-gateway.port';
import { chainFailure } from '../../../shared/chain/contract-errors';
import { safeNumber } from '../../../shared/kernel/units';
export class GetBalance {
    constructor(private readonly chain: ChainGateway) {
    }
    async execute(user: {
        wallet: string;
    }, market: {
        id: string;
        chainId: string;
    }) {
        try {
            return {
                marketId: market.id, wh: safeNumber(await this.chain.read('balanceOf', [user.wallet, BigInt(market.chainId)]))
            };
        }
        catch (error) {
            return chainFailure(error);
        }
    }
}
