import type { BuyRule, SellRule } from '@gunes-payi/shared';
import { formatMon4, BUY_MODE_LABEL } from './format';
export const buyModeLabel = (mode: BuyRule['mode']) => BUY_MODE_LABEL[mode];
export const sellRuleSummary = (rule: SellRule) => rule.mode === 'manual' ? 'Elle satış' : `Tam otomatik · %${rule.sellPercent}`;
export const minPriceText = (rule: SellRule) => formatMon4(rule.minPrice);
