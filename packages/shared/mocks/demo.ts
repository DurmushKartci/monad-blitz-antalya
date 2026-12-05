/** Optional S-16 additions for existing JSON fixtures; original fixtures stay usable by old clients. */
import type { ClockResponse, UserResponse } from '../src/api';
import type { Market } from '../src/types';
import type { ServerEvent } from '../src/events';
export const clock: ClockResponse = { demoTime: '2026-12-05T12:15:00.000Z', slot: 21, dayIndex: 0, secondsPerSlot: 1, running: true, nextSettlementInSec: 12 };
export const marketExtensions: Pick<Market, 'chainPrice' | 'projectedPrice' | 'projectedSupplyWh'> = {
  chainPrice: { wei: '1000000000000000', mon: 0.001 }, projectedPrice: { wei: '900000000000000', mon: 0.0009 }, projectedSupplyWh: 22222
};
export const userExtensions: Pick<UserResponse, 'pendingProductionWh' | 'pendingConsumptionWh'> = { pendingProductionWh: 450, pendingConsumptionWh: 120 };
export const tick: ServerEvent = { id: 'tick:1796462100000:21', type: 'tick', at: '2026-12-05T10:35:00.000Z', marketId: '', data: {
  clock, markets: [{ id: '1', chainPrice: marketExtensions.chainPrice!, projectedPrice: marketExtensions.projectedPrice!, chainSupplyWh: 20000, projectedSupplyWh: 22222 }]
} };
