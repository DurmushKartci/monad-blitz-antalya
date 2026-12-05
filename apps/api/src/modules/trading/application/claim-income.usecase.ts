import type * as Api from '../../../../../../packages/shared/src/api';
import { fail } from '../../../shared/kernel/errors';
import { amount } from '../../../shared/kernel/units';
import type { MarketReaderPort as MarketReader } from '../../market/application/market.port';
import type { UserSigner as SignAsUserService } from '../../wallet/application/wallet.port';
import type { PoolShareReader as GetPoolShare } from './trading.port';
export class ClaimIncome {
    constructor(private readonly markets: MarketReader, private readonly signer: SignAsUserService, private readonly shares: GetPoolShare) {
    }
    async execute(user: {
        id: string;
        wallet: string;
    }, input: Api.ClaimRequest): Promise<Api.ClaimResponse> {
        const market = await this.markets.get(input.marketId), result = await this.signer.execute(user, 'claim', [BigInt(market.chainId)]);
        const event = result.events.find(event => event.eventName === 'Claimed');
        if (!event)
            fail('MISSING_CHAIN_EVENT', 'Gelir çekimi zincirden doğrulanamadı.', 502);
        return {
            tx: result.tx, amount: amount(event.args.amount), poolShare: await this.shares.execute(user.id, user.wallet as `0x${string}`, market.chainId)
        };
    }
}
