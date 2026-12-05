import { CustodialWallet } from './custodial-wallet';
export const WALLET_VAULT = Symbol('WalletVault');
export interface WalletVault {
    create(): CustodialWallet;
    decrypt(encrypted: string): `0x${string}`;
}
