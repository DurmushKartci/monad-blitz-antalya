import type * as Api from '../../../../../../packages/shared/src/api';
import { fail } from '../../../shared/kernel/errors';
import type { MarketReaderPort as MarketReader } from '../../market/application/market.port';
import type { UserSigner as SignAsUserService } from '../../wallet/application/wallet.port';
import { AssetRepository } from '../domain/asset.repository.port';
import type { BuyRuleSetter as SetBuyRule } from './asset.port';
export class RegisterConnection {
    constructor(private readonly markets: MarketReader, private readonly signer: SignAsUserService, private readonly repo: AssetRepository, private readonly rules: SetBuyRule) {
    }
    async execute(user: {
        id: string;
        wallet: string;
    }, input: Api.CreateConnectionRequest): Promise<Api.CreateConnectionResponse> {
        const market = await this.markets.get(input.marketId);
        const result = await this.signer.execute(user, 'registerConnection', [BigInt(market.chainId), ['home', 'shop', 'facility'].indexOf(input.kind)]);
        const event = result.events.find(event => event.eventName === 'ConnectionRegistered');
        if (!event)
            fail('MISSING_CHAIN_EVENT', 'Bağlantı kaydı zincirden doğrulanamadı.', 502);
        const id = String(event.args.connId ?? event.args.connectionId);
        await this.repo.nameConnection(id, input.name);
        return this.rules.execute(user, id, input.rule);
    }
}
