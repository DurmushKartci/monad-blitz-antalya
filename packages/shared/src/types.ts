/** Zincirde tam sayı Wh; Number.isSafeInteger ve >= 0 olmalı. */
export type Wh = number;
export type Id = string;
export type ISODate = string;
/** wei işlem için kesin değer, mon yalnız gösterim; 1 MON = 10^18 wei. */
export interface MonAmount { wei: string; mon: number }
/** MON/kWh. İşlem toplamı = birim fiyat × wh / 1000. */
export type UnitPrice = MonAmount;
export interface TxRef { hash: string; explorerUrl: string }
export interface PublicUser { id: Id; name: string; walletAddress: string }
/** Şifre/özet ve özel anahtar hiçbir cevapta bulunmaz. */
export interface User extends PublicUser { email: string; createdAt: ISODate }
export type MarketKind = 'site' | 'apartman' | 'fabrika' | 'osb';
export interface Market {
  id: Id; chainId: string; name: string; kind: MarketKind; manager: PublicUser;
  refPrice: UnitPrice; refSupplyWh: Wh; floor: UnitPrice; cap: UnitPrice;
  chainPrice?: UnitPrice; projectedPrice?: UnitPrice; projectedSupplyWh?: Wh;
  supplyWh: Wh; currentPrice: UnitPrice; updatedAt: ISODate;
}
export interface SellRule { mode: 'auto' | 'manual'; sellPercent: number; minPrice: UnitPrice }
export interface BuyRule {
  mode: 'consumption' | 'daily_target' | 'off'; maxPrice: UnitPrice;
  dailyBudget: MonAmount; deposit: MonAmount; dailyTargetWh: Wh;
}
export interface Panel {
  id: Id; chainId: string; userId: Id; marketId: Id; name: string;
  capacityKwp: number; meterAddress: string; approved: boolean; rule: SellRule;
}
export type ConnectionKind = 'home' | 'shop' | 'facility';
export interface Connection {
  id: Id; chainId: string; userId: Id; marketId: Id; name: string;
  kind: ConnectionKind; approved: boolean; rule: BuyRule;
}
export interface Reading {
  simulated?: boolean;
  id: Id; kind: 'production' | 'consumption'; sourceId: Id; marketId: Id;
  slot: ISODate; wh: Wh; tx: TxRef; blockNumber: string;
}
export interface Trade {
  simulated?: boolean;
  id: Id; marketId: Id; buyer: PublicUser; wh: Wh; unitPrice: UnitPrice;
  total: MonAmount; isAuto: boolean; at: ISODate; tx: TxRef;
}
export interface PoolSnapshot { demoTime?: ISODate | null; projected?: boolean; marketId: Id; at: ISODate; supplyWh: Wh; price: UnitPrice }
export interface PoolShare {
  userId: Id; marketId: Id; shares: string; totalShares: string;
  claimableIncome: MonAmount;
}
export interface Certificate {
  simulated?: boolean;
  no: string; owner: PublicUser; marketId: Id; connectionId: Id | null;
  wh: Wh; issuedAt: ISODate; tx: TxRef; originReadings: Reading[];
}
export interface MarketBalance { marketId: Id; wh: Wh }

/** Simulated records have no explorer reference; legacy on-chain types stay unchanged. */
export type SimulatedReading = Omit<Reading, 'tx' | 'blockNumber' | 'simulated'> & { simulated: true; tx?: TxRef; blockNumber?: string };
export type SimulatedTrade = Omit<Trade, 'tx' | 'simulated'> & { simulated: true; tx?: TxRef };
export type SimulatedCertificate = Omit<Certificate, 'tx' | 'simulated'> & { simulated: true; tx?: TxRef };
export interface DailyEnergySummary {
  /** True when any contributing record is simulated (including mixed days). */
  simulated?: boolean;
  date: string; productionKwh: number; consumptionKwh: number; boughtKwh: number;
  averagePrice: UnitPrice; certificateCount: number;
}
