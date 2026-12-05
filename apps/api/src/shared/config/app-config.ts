import { config } from 'dotenv';
import { resolve } from 'node:path';
if (process.env.NODE_ENV !== 'test')
    config({
        path: resolve(process.cwd(), 'apps/api/.env')
    });
// Compiled startup runs from dist/apps/api/src; cwd config is also supported.
if (process.env.NODE_ENV !== 'test')
    config({
        path: resolve(process.cwd(), '.env')
    });
export function required(name: string): string {
    const value = process.env[name];
    if (!value)
        throw new Error(`${name} ortam değişkeni gerekli.`);
    return value;
}
export const enabled = (name: string) => process.env[name] === 'true';
export function validateConfig() {
    if (required('JWT_SECRET').length < 32)
        throw new Error('JWT_SECRET en az 32 karakter olmalı.');
    if (!/^[a-f\d]{64}$/i.test(required('WALLET_ENC_KEY')))
        throw new Error('WALLET_ENC_KEY 32 bayt hex olmalı.');
    for (const name of ['PORT', 'SLOT_SECONDS', 'DEMO_DAY_MINUTES', 'SECONDS_PER_SLOT', 'SETTLE_SECONDS']) {
        if (process.env[name] && (!Number.isFinite(Number(process.env[name])) || Number(process.env[name]) <= 0))
            throw new Error(`${name} pozitif olmalı.`);
    }
    if (process.env.CHAIN_ID && process.env.CHAIN_ID !== '10143')
        throw new Error('Yalnız Monad testnet (10143) desteklenir.');
}
