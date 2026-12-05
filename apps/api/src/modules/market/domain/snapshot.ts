import type { UnitPrice } from '../../../../../../packages/shared/src/types';
export class Snapshot {
    id!: string;
    marketId!: string;
    at!: string;
    supplyWh!: number;
    price!: UnitPrice;
}
