import type { PublicUser, Reading as SharedReading, TxRef } from '../../../../../../packages/shared/src/types';
export class Certificate {
    no!: string;
    owner!: PublicUser;
    marketId!: string;
    connectionId!: string | null;
    wh!: number;
    issuedAt!: string;
    tx!: TxRef;
    originReadings!: SharedReading[];
}
