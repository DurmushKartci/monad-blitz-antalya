import type { Address, ChainResult } from '../../../shared/chain/chain-gateway.port';
export interface SigningUser {
    id: string;
    wallet: string;
}
export const WALLET_CREATOR = Symbol('WalletCreator');
export const USER_SIGNER = Symbol('UserSigner');
export interface WalletCreator {
    execute(): {
        address: Address;
        encryptedKey: string;
    };
}
export interface UserSigner {
    execute(user: {
        id: string;
    }, name: string, args: readonly unknown[], value?: bigint): Promise<ChainResult>;
}
