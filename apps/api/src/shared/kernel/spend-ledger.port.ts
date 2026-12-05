export const SPEND_LEDGER = Symbol('SpendLedger');
export interface SpendSummary { lastHourWei: string; totalWei: string; }
export interface SpendLedger {
    reserve(wei: bigint, category: string, hourlyLimit: bigint): Promise<string>;
    confirm(id: string, wei: bigint, category: string, hash: string): Promise<void>;
    summary(): Promise<SpendSummary>;
}
