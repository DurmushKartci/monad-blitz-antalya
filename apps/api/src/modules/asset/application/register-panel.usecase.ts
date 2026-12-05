import type * as Api from '../../../../../../packages/shared/src/api';
import { fail } from '../../../shared/kernel/errors';
import type { MarketReaderPort as MarketReader } from '../../market/application/market.port';
import type { UserSigner as SignAsUserService } from '../../wallet/application/wallet.port';
import { AssetRepository } from '../domain/asset.repository.port';
import type { SellRuleSetter as SetSellRule } from './asset.port';
export class RegisterPanel {
    constructor(private readonly markets: MarketReader, private readonly signer: SignAsUserService, private readonly repo: AssetRepository, private readonly rules: SetSellRule) {
    }
    async execute(user: {
        id: string;
        wallet: string;
    }, input: Api.CreatePanelRequest): Promise<Api.CreatePanelResponse> {
        const market = await this.markets.get(input.marketId);
        const result = await this.signer.execute(user, 'registerPanel', [BigInt(market.chainId), BigInt(Math.round(input.capacityKwp * 1000))]);
        const event = result.events.find(event => event.eventName === 'PanelRegistered');
        if (!event)
            fail('MISSING_CHAIN_EVENT', 'Panel kaydı zincirden doğrulanamadı.', 502);
        const id = String(event.args.panelId);
        await this.repo.namePanel(id, input.name);
        const response = await this.rules.execute(user, id, input.rule);
        return response;
    }
}
