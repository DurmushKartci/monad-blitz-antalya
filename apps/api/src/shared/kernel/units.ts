import type { MonAmount, TxRef } from '../../../../../packages/shared/src/types';
export type Wh = number;
export type Wei = bigint;
export const kwh = (wh: Wh) => wh / 1000;
export const amount = (wei: bigint | string): MonAmount => ({
    wei: String(wei), mon: Number(wei) / 1e18
});
export const txRef = (hash: string): TxRef => ({
    hash, explorerUrl: hash ? `https://testnet.monadvision.com/tx/${hash}` : ''
});
export function safeNumber(value: bigint | number | string): number {
    const result = Number(value);
    if (!Number.isSafeInteger(result) || result < 0)
        throw new Error('Zincir sayısı güvenli tamsayı değil.');
    return result;
}
