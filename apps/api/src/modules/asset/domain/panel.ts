import type { SellRule } from '../../../../../../packages/shared/src/types';
export class Panel {
    id!: string;
    chainId!: string;
    userId!: string;
    marketId!: string;
    name!: string;
    capacityKwp!: number;
    meterAddress!: string;
    approved!: boolean;
    rule!: SellRule;
}
