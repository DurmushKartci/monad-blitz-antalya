import { Global, Module } from '@nestjs/common';
import { CHAIN_GATEWAY } from '../../shared/chain/chain-gateway.port.ts';
import { USER_DIRECTORY } from '../identity/application/user-directory.port.ts';
import { INDEXER } from '../../shared/kernel/indexer.port';
import { CreateWallet } from './application/create-wallet.usecase.ts';
import { SignAsUserService } from './application/sign-as-user.service.ts';
import { USER_SIGNER, WALLET_CREATOR } from '../../shared/kernel/wallet.port';
import { GAS_FUNDER } from '../../shared/kernel/gas-funder.port';
import { WALLET_VAULT } from './domain/wallet-vault.port.ts';
import { AesGcmWalletVault } from './infrastructure/aes-gcm-wallet-vault.ts';
import { ChainGasFunder } from './infrastructure/chain-gas-funder.ts';
@Global()
@Module({
    providers: [
        {
            provide: WALLET_VAULT, useFactory: () => new AesGcmWalletVault(), inject: []
        },
        {
            provide: GAS_FUNDER, useFactory: (p0: ConstructorParameters<typeof ChainGasFunder>[0]) => new ChainGasFunder(p0), inject: [CHAIN_GATEWAY]
        },
        {
            provide: CreateWallet, useFactory: (p0: ConstructorParameters<typeof CreateWallet>[0]) => new CreateWallet(p0), inject: [WALLET_VAULT]
        },
        {
            provide: SignAsUserService, useFactory: (p0: ConstructorParameters<typeof SignAsUserService>[0], p1: ConstructorParameters<typeof SignAsUserService>[1], p2: ConstructorParameters<typeof SignAsUserService>[2], p3: ConstructorParameters<typeof SignAsUserService>[3]) => new SignAsUserService(p0, p1, p2, p3), inject: [USER_DIRECTORY, WALLET_VAULT, CHAIN_GATEWAY, INDEXER]
        }, {
            provide: WALLET_CREATOR, useExisting: CreateWallet
        }, {
            provide: USER_SIGNER, useExisting: SignAsUserService
        }
    ],
    controllers: [], exports: [CreateWallet, SignAsUserService, GAS_FUNDER, WALLET_CREATOR, USER_SIGNER]
})
export class WalletModule {
}
