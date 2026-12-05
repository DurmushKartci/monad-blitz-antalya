import type { Certificate, Id, ISODate, MonAmount, PoolShare, PoolSnapshot, Reading, Trade, TxRef, Wh } from './types.ts';
interface Envelope<T extends string, D> { id: string; type: T; at: ISODate; marketId: Id; data: D }
/** SSE event = type, id = id, data = bu nesnenin JSON'u. Last-Event-ID ile devam. */
export type ServerEvent =
  | Envelope<'production', Reading & { kind: 'production' }>
  | Envelope<'consumption', Reading & { kind: 'consumption' }>
  | Envelope<'poolDeposit', { userId: Id; wh: Wh; poolShare: PoolShare; tx: TxRef }>
  | Envelope<'priceChanged', PoolSnapshot>
  | Envelope<'trade', Trade>
  | Envelope<'certificate', Certificate>
  | Envelope<'claim', { userId: Id; amount: MonAmount; tx: TxRef }>;
