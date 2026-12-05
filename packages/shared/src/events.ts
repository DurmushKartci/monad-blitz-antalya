import type { ClockResponse } from './api';
import type { UnitPrice } from './types';
import type { Certificate, Id, ISODate, MonAmount, PoolShare, PoolSnapshot, Reading, Trade, TxRef, Wh } from './types.ts';
interface Envelope<T extends string, D> { id: string; type: T; at: ISODate; marketId: Id; data: D }
/** SSE event = type, id = id, data = bu nesnenin JSON'u. Last-Event-ID ile devam. */
export type ServerEvent =
  | Envelope<'tick', { clock: ClockResponse; markets: { id: Id; chainPrice: UnitPrice; projectedPrice: UnitPrice; chainSupplyWh: Wh; projectedSupplyWh: Wh }[] }>
  | Envelope<'demoStopped', { reason: 'SPEND_LIMIT' }>

  | Envelope<'production', Reading & { kind: 'production' }>
  | Envelope<'consumption', Reading & { kind: 'consumption' }>
  | Envelope<'poolDeposit', { userId: Id; wh: Wh; poolShare: PoolShare; tx: TxRef }>
  | Envelope<'priceChanged', PoolSnapshot>
  | Envelope<'trade', Trade>
  | Envelope<'certificate', Certificate>
  | Envelope<'claim', { userId: Id; amount: MonAmount; tx: TxRef }>;
