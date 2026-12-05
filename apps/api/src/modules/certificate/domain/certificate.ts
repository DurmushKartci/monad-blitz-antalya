import type { PublicUser, Reading as SharedReading, TxRef } from '../../../../../../packages/shared/src/types';
export class Certificate {
    simulated?: boolean;
    no!: string;
    owner!: PublicUser;
    marketId!: string;
    connectionId!: string | null;
    wh!: number;
    issuedAt!: string;
    tx!: TxRef | null;
    originReadings!: SharedReading[];
}
