import type * as Api from '../../../../../../packages/shared/src/api';
import type { BuyRule } from '../../../../../../packages/shared/src/types';
import type { UserSigner as SignAsUserService } from '../../wallet/application/wallet.port';
import { normalizeBuy as buyRule } from '../domain/buy-rule';
import type { AssetReaderPort as AssetReader } from './asset.port';
export class SetBuyRule {
    constructor(private readonly assets: AssetReader, private readonly signer: SignAsUserService) {
    }
    async execute(user: {
        id: string;
        wallet: string;
    }, id: string, input: BuyRule): Promise<Api.ConnectionRuleResponse> {
        const connection = await this.assets.connection(id, user), rule = buyRule(input, connection.rule.deposit);
        const result = await this.signer.execute(user, 'setBuyRule', [BigInt(connection.chainId), ['off', 'consumption', 'daily_target'].indexOf(rule.mode), BigInt(rule.maxPrice.wei), BigInt(rule.dailyBudget.wei), BigInt(rule.dailyTargetWh)]);
        return {
            tx: result.tx, connection: await this.assets.connection(id, user)
        };
    }
}
