import type { SellRule } from '../../../../../../packages/shared/src/types';
import { amount } from '../../../shared/kernel/units';
export type { SellRule };
export const defaultSell = (): SellRule => ({
    mode: 'manual', sellPercent: 0, minPrice: amount(0n)
});
export const normalizeSell = (rule: SellRule): SellRule => ({
    mode: rule.mode, sellPercent: rule.sellPercent, minPrice: amount(rule.minPrice.wei)
});
