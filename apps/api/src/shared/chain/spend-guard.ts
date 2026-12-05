import { fail } from '../kernel/errors';
import type { Hex } from './chain-gateway.port';
export interface TransactionCost {
    hash: Hex;
    kind: string;
    gasWei: string;
    valueWei: string;
}
/** Conservative reservation includes transfers and gas caps, across every signer in this process. */
export class SpendGuard {
    readonly transactions: TransactionCost[] = [];
    private reserved = 0n;
    constructor(private readonly limit: bigint) {
    }
    reserve(gas: bigint, maxFee: bigint, value: bigint) {
        const upperBound = gas * maxFee + value;
        if (upperBound < 0n || this.reserved + upperBound > this.limit)
            fail('SPEND_LIMIT', 'Testnet denemesi için harcama sınırına ulaşıldı.');
        this.reserved += upperBound;
        return upperBound;
    }
    confirm(reservation: bigint, hash: Hex, kind: string, gas: bigint, effectivePrice: bigint, value: bigint) {
        const gasWei = gas * effectivePrice;
        this.reserved -= reservation - gasWei - value;
        this.transactions.push({
            hash, kind, gasWei: String(gasWei), valueWei: String(value)
        });
    }
}
