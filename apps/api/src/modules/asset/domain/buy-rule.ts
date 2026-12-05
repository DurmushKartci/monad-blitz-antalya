import type { BuyRule } from '../../../../../../packages/shared/src/types';
import { amount } from '../../../shared/kernel/units';
export type { BuyRule };
export const defaultBuy = (): BuyRule => ({
    mode: 'off', maxPrice: amount(0n), dailyBudget: amount(0n), deposit: amount(0n), dailyTargetWh: 0
});
export const normalizeBuy = (rule: BuyRule, deposit = amount(0n)): BuyRule => ({
    mode: rule.mode, maxPrice: amount(rule.maxPrice.wei), dailyBudget: amount(rule.dailyBudget.wei), dailyTargetWh: rule.dailyTargetWh, deposit
});
