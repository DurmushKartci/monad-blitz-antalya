import type { Trade } from '../domain/trade';
import { fail } from '../../../shared/kernel/errors';
export const tradeDto = ({ connectionId: _c, ...trade }: Trade) => {
    if (!trade.tx) fail('SIMULATED_REFERENCE', 'Simüle işlem zincir kaydı değildir.');
    return { ...trade, tx: trade.tx };
};
