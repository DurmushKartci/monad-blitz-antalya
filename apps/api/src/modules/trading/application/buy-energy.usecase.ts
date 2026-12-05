import type * as Api from '../../../../../../packages/shared/src/api';
import { ChainGateway } from '../../../shared/chain/chain-gateway.port';
import { fail } from '../../../shared/kernel/errors';
import type { MarketReaderPort as MarketReader } from '../../market/application/market.port';
import type { UserSigner as SignAsUserService } from '../../wallet/application/wallet.port';
import { TradingRepository } from '../domain/trading.repository.port';
import type { BalanceReader as GetBalance } from './trading.port';
import { tradeDto } from './views';
export class BuyEnergy {
    constructor(private readonly markets: MarketReader, private readonly signer: SignAsUserService, private readonly balances: GetBalance, private readonly repo: TradingRepository, private readonly chain: ChainGateway) {
    }
    async execute(user: {
        id: string;
        wallet: string;
    }, input: Api.BuyRequest): Promise<Api.BuyResponse> {
        const market = await this.markets.get(input.marketId);
        const price: bigint = await this.chain.read('price', [BigInt(market.chainId)]);
        if (price > BigInt(input.maxUnitPrice.wei))
            fail('PRICE_LIMIT', 'Güncel fiyat belirlediğiniz sınırı aşıyor.');
        const result = await this.signer.execute(user, 'buy', [BigInt(market.chainId), BigInt(input.wh), BigInt(input.maxUnitPrice.wei)], BigInt(input.maxUnitPrice.wei) * BigInt(input.wh) / 1000n);
        const trade = await this.repo.byHash(result.tx.hash);
        return {
            tx: result.tx, trade: tradeDto(trade), balance: await this.balances.execute(user, market)
        };
    }
}
