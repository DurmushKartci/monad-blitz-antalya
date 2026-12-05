import type * as Api from '../../../../../../packages/shared/src/api';
import type { SellRule } from '../../../../../../packages/shared/src/types';
import type { UserSigner as SignAsUserService } from '../../wallet/application/wallet.port';
import { normalizeSell as sellRule } from '../domain/sell-rule';
import type { AssetReaderPort as AssetReader } from './asset.port';
export class SetSellRule {
    constructor(private readonly assets: AssetReader, private readonly signer: SignAsUserService) {
    }
    async execute(user: {
        id: string;
        wallet: string;
    }, id: string, input: SellRule): Promise<Api.PanelRuleResponse> {
        const panel = await this.assets.panel(id, user), rule = sellRule(input);
        const result = await this.signer.execute(user, 'setSellRule', [BigInt(panel.chainId), rule.mode === 'auto', BigInt(Math.round(rule.sellPercent * 100)), BigInt(rule.minPrice.wei)]);
        return {
            tx: result.tx, panel: await this.assets.panel(id, user)
        };
    }
}
