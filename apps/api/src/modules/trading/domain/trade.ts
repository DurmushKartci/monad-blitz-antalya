import type { MonAmount, PublicUser, TxRef, UnitPrice } from '../../../../../../packages/shared/src/types';
export class Trade {
    simulated?: boolean;
    id!: string;
    marketId!: string;
    buyer!: PublicUser;
    wh!: number;
    unitPrice!: UnitPrice;
    total!: MonAmount;
    isAuto!: boolean;
    at!: string;
    tx!: TxRef | null;
    connectionId!: string | null;
}
