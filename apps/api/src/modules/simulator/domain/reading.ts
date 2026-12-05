import type { TxRef } from '../../../../../../packages/shared/src/types';
export class Reading {
    simulated?: boolean;
    id!: string;
    kind!: 'production' | 'consumption';
    sourceId!: string;
    marketId!: string;
    slot!: string;
    wh!: number;
    tx!: TxRef | null;
    blockNumber!: string | null;
    shortfallWh!: number;
    handled!: boolean;
}
