export type PendingReading = { id: string; kind: 'production' | 'consumption'; sourceId: string; marketId: string; userId: string; window: number; wh: number; state: 'pending' | 'batch' | 'done' | 'expired' };
export const PENDING_READINGS = Symbol('PendingReadings');
export interface PendingReadings {
    append(rows: PendingReading[]): Promise<void>;
    list(): Promise<PendingReading[]>;
    expireBefore(window: number): Promise<void>;
    batches(window: number): Promise<PendingReading[]>;
    complete(id: string): Promise<void>;
    project(markets: { id: string; supplyWh: number; demoTime?: string; price: { wei: string; mon: number }; at: string }[]): Promise<void>;
}
