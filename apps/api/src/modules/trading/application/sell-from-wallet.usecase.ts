import type * as Api from '../../../../../../packages/shared/src/api';
import type { MarketReaderPort as MarketReader } from '../../market/application/market.port';
import type { UserSigner as SignAsUserService } from '../../wallet/application/wallet.port';
import type { BalanceReader as GetBalance, PoolShareReader as GetPoolShare } from './trading.port';
export class SellFromWallet {
    constructor(private readonly markets: MarketReader, private readonly signer: SignAsUserService, private readonly balances: GetBalance, private readonly shares: GetPoolShare) {
    }
    async execute(user: {
        id: string;
        wallet: string;
    }, input: Api.SellRequest): Promise<Api.SellResponse> {
        const market = await this.markets.get(input.marketId), result = await this.signer.execute(user, 'sellFromWallet', [BigInt(market.chainId), BigInt(input.wh)]);
        return {
            tx: result.tx, poolShare: await this.shares.execute(user.id, user.wallet as `0x${string}`, market.chainId), balance: await this.balances.execute(user, market)
        };
    }
}
