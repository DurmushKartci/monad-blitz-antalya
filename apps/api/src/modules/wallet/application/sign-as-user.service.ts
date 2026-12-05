import { ChainGateway } from '../../../shared/chain/chain-gateway.port';
import { fail } from '../../../shared/kernel/errors';
import { UserDirectory } from '../../identity/application/user-directory.port';
import { Indexer } from '../../indexer/application/indexer.port';
import { WalletVault } from '../domain/wallet-vault.port';
export class SignAsUserService {
    constructor(private readonly users: UserDirectory, private readonly vault: WalletVault, private readonly chain: ChainGateway, private readonly indexer: Indexer) {
    }
    async execute(user: {
        id: string;
    }, name: string, args: readonly unknown[], value = 0n) {
        const stored = await this.users.get(user.id, true);
        if (!stored)
            fail('UNAUTHORIZED', 'Oturum geçersiz.', 401);
        const result = await this.chain.write(this.vault.decrypt(stored.encryptedKey), name, args, value);
        await this.indexer.syncTo(result.receipt.blockNumber);
        return result;
    }
}
