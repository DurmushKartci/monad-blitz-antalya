import { SpendLedger } from '../kernel/spend-ledger.port';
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
    constructor(private readonly limit: bigint, private readonly ledger?: SpendLedger, private readonly onLimit: () => void = () => undefined) {
    }
    async authorize(gas: bigint, maxFee: bigint, value: bigint, category: string) {
        try {
            if (!this.ledger) throw new Error('Kalıcı harcama kaydı gerekli.');
            return await this.ledger.reserve(gas * maxFee + value, category, this.limit);
        } catch (error) {
            if ((error as { code?: string }).code === 'SPEND_LIMIT') this.onLimit();
            throw error;
        }
    }
    async settled(id: string, hash: Hex, kind: string, gas: bigint, effectivePrice: bigint, value: bigint) {
        const gasWei = gas * effectivePrice;
        await this.ledger!.confirm(id, gasWei + value, kind, hash);
        this.transactions.push({ hash, kind, gasWei: String(gasWei), valueWei: String(value) });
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
