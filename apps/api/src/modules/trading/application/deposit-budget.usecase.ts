import type * as Api from '../../../../../../packages/shared/src/api';
import { fail } from '../../../shared/kernel/errors';
import type { AssetReaderPort as AssetReader } from '../../asset/application/asset.port';
import type { UserSigner as SignAsUserService } from '../../wallet/application/wallet.port';
export class DepositBudget {
    constructor(private readonly assets: AssetReader, private readonly signer: SignAsUserService) {
    }
    async execute(user: {
        id: string;
        wallet: string;
    }, input: Api.DepositRequest, withdraw = false): Promise<Api.DepositResponse> {
        await this.assets.connection(input.connectionId, user);
        const value = BigInt(input.amount.wei);
        if (value === 0n)
            fail('INVALID_AMOUNT', 'Tutar sıfırdan büyük olmalı.');
        const result = await this.signer.execute(user, withdraw ? 'withdraw' : 'deposit', withdraw ? [value] : [], withdraw ? 0n : value);
        return {
            tx: result.tx, connection: await this.assets.connection(input.connectionId, user)
        };
    }
}
