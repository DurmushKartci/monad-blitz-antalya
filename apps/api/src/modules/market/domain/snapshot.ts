import type { UnitPrice } from '../../../../../../packages/shared/src/types';
export class Snapshot {
    demoTime?: string | null;
    id!: string;
    marketId!: string;
    at!: string;
    supplyWh!: number;
    price!: UnitPrice;
}
