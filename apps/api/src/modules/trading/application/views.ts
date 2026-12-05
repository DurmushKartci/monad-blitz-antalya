import type { Trade } from '../domain/trade';
export const tradeDto = ({ connectionId: _c, ...trade }: Trade) => trade;
