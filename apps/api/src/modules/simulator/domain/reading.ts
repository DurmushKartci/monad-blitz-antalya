import type { TxRef } from '../../../../../../packages/shared/src/types';
export class Reading {
    id!: string;
    kind!: 'production' | 'consumption';
    sourceId!: string;
    marketId!: string;
    slot!: string;
    wh!: number;
    tx!: TxRef;
    blockNumber!: string;
    shortfallWh!: number;
    handled!: boolean;
}
