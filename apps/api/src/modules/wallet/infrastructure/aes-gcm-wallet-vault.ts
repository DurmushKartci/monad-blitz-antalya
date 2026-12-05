import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts';
import { required } from '../../../shared/config/app-config';
import { WalletVault } from '../domain/wallet-vault.port';
function key(hex: string): Buffer {
    if (!/^[a-f\d]{64}$/i.test(hex))
        throw new Error('WALLET_ENC_KEY 32 bayt hex olmalı.');
    return Buffer.from(hex, 'hex');
}
export function encryptKey(value: string, secret = required('WALLET_ENC_KEY')): string {
    const iv = randomBytes(12), cipher = createCipheriv('aes-256-gcm', key(secret), iv);
    const encrypted = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
    return ['v1', iv.toString('hex'), cipher.getAuthTag().toString('hex'), encrypted.toString('hex')].join(':');
}
export function decryptKey(value: string, secret = required('WALLET_ENC_KEY')): string {
    const [version, iv, tag, encrypted] = value.split(':');
    if (version !== 'v1' || !iv || !tag || !encrypted)
        throw new Error('Geçersiz şifreli anahtar.');
    const cipher = createDecipheriv('aes-256-gcm', key(secret), Buffer.from(iv, 'hex'));
    cipher.setAuthTag(Buffer.from(tag, 'hex'));
    return Buffer.concat([cipher.update(Buffer.from(encrypted, 'hex')), cipher.final()]).toString('utf8');
}
export class AesGcmWalletVault implements WalletVault {
    create() {
        const key = generatePrivateKey();
        return {
            address: privateKeyToAccount(key).address, encryptedKey: encryptKey(key)
        };
    }
    decrypt(value: string) {
        return decryptKey(value) as `0x${string}`;
    }
}
