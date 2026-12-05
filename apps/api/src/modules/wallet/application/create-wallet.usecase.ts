import { WalletVault } from '../domain/wallet-vault.port';
export class CreateWallet {
    constructor(private readonly vault: WalletVault) {
    }
    execute() {
        return this.vault.create();
    }
}
