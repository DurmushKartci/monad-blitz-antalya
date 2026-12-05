import { Column, CreateDateColumn, Entity, Index, PrimaryColumn, PrimaryGeneratedColumn } from 'typeorm';
import type { BuyRule, SellRule, PublicUser, UnitPrice, MonAmount, TxRef, Reading, MarketKind, ConnectionKind } from '../../../packages/shared/src/types';
@Entity('users')
export class UserEntity {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Column('text') name!: string;
  @Column('text', { unique: true }) email!: string;
  @Column('text', { name: 'password_hash', select: false }) passwordHash!: string;
  @Column('text', { unique: true }) wallet!: string;
  @Column('text', { name: 'encrypted_key', select: false }) encryptedKey!: string;
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' }) createdAt!: Date;
}
@Entity('markets')
export class MarketEntity {
  @PrimaryColumn('text') id!: string;
  @Column('text', { name: 'chain_id', unique: true }) chainId!: string;
  @Column('text') name!: string;
  @Column('text') kind!: MarketKind;
  @Column('jsonb') manager!: PublicUser;
  @Column('jsonb', { name: 'ref_price' }) refPrice!: UnitPrice;
  @Column('double precision', { name: 'ref_supply' }) refSupplyWh!: number;
  @Column('jsonb') floor!: UnitPrice;
  @Column('jsonb') cap!: UnitPrice;
  @Column('double precision', { name: 'supply_wh', default: 0 }) supplyWh!: number;
  @Column('jsonb', { name: 'current_price' }) currentPrice!: UnitPrice;
  @Column('text', { name: 'updated_at' }) updatedAt!: string;
}
@Entity('panels')
export class PanelEntity {
  @PrimaryColumn('text') id!: string;
  @Column('text', { name: 'chain_id', unique: true }) chainId!: string;
  @Index() @Column('text', { name: 'user_id' }) userId!: string;
  @Index() @Column('text', { name: 'market_id' }) marketId!: string;
  @Column('text') name!: string;
  @Column('double precision', { name: 'capacity_kwp' }) capacityKwp!: number;
  @Column('text', { name: 'meter' }) meterAddress!: string;
  @Column('boolean', { default: true }) approved!: boolean;
  @Column('jsonb') rule!: SellRule;
}
@Entity('connections')
export class ConnectionEntity {
  @PrimaryColumn('text') id!: string;
  @Column('text', { name: 'chain_id', unique: true }) chainId!: string;
  @Index() @Column('text', { name: 'user_id' }) userId!: string;
  @Index() @Column('text', { name: 'market_id' }) marketId!: string;
  @Column('text') name!: string;
  @Column('text') kind!: ConnectionKind;
  @Column('boolean', { default: true }) approved!: boolean;
  @Column('jsonb') rule!: BuyRule;
}
@Entity('readings')
@Index(['kind', 'sourceId', 'slot'], { unique: true })
export class ReadingEntity {
  @PrimaryColumn('text') id!: string;
  @Column('text') kind!: 'production' | 'consumption';
  @Index() @Column('text', { name: 'source_id' }) sourceId!: string;
  @Index() @Column('text', { name: 'market_id' }) marketId!: string;
  @Column('text') slot!: string;
  @Column('double precision') wh!: number;
  @Column('jsonb') tx!: TxRef;
  @Column('text', { name: 'block' }) blockNumber!: string;
  @Column('double precision', { name: 'shortfall_wh', default: 0 }) shortfallWh!: number;
  @Column('boolean', { default: false }) handled!: boolean;
}
@Entity('trades')
export class TradeEntity {
  @PrimaryColumn('text') id!: string;
  @Index() @Column('text', { name: 'market_id' }) marketId!: string;
  @Column('jsonb') buyer!: PublicUser;
  @Column('double precision') wh!: number;
  @Column('jsonb', { name: 'unit_price' }) unitPrice!: UnitPrice;
  @Column('jsonb') total!: MonAmount;
  @Column('boolean', { name: 'is_auto' }) isAuto!: boolean;
  @Column('text') at!: string;
  @Column('jsonb') tx!: TxRef;
  @Column('text', { name: 'connection_id', nullable: true }) connectionId!: string | null;
}
@Entity('pool_snapshots')
export class SnapshotEntity {
  @PrimaryColumn('text') id!: string;
  @Index() @Column('text', { name: 'market_id' }) marketId!: string;
  @Column('text') at!: string;
  @Column('double precision', { name: 'supply_wh' }) supplyWh!: number;
  @Column('jsonb') price!: UnitPrice;
}
@Entity('certificates')
export class CertificateEntity {
  @PrimaryColumn('text') no!: string;
  @Column('jsonb') owner!: PublicUser;
  @Index() @Column('text', { name: 'market_id' }) marketId!: string;
  @Column('text', { name: 'connection_id', nullable: true }) connectionId!: string | null;
  @Column('double precision') wh!: number;
  @Column('text', { name: 'issued_at' }) issuedAt!: string;
  @Column('jsonb') tx!: TxRef;
  @Column('jsonb', { name: 'origin_readings', default: [] }) originReadings!: Reading[];
}
@Entity('indexer_state')
export class IndexerStateEntity {
  @PrimaryColumn('text') id!: string;
  @Column('text', { name: 'last_block' }) lastBlock!: string;
}
// Durable SSE replay and cursor atomically commit with the projections.
@Entity('server_events')
export class EventEntity {
  @PrimaryColumn('text') id!: string;
  @Column('text', { name: 'block_number' }) blockNumber!: string;
  @Column('integer', { name: 'log_index' }) logIndex!: number;
  @Index() @Column('text', { name: 'market_id' }) marketId!: string;
  @Column('jsonb') event!: import('../../../packages/shared/src/events').ServerEvent;
}
@Entity('wallet_budgets')
export class WalletBudgetEntity {
  @PrimaryColumn('text') wallet!: string;
  @Column('text', { name: 'amount_wei' }) amountWei!: string;
}
export const ENTITIES = [WalletBudgetEntity, UserEntity, MarketEntity, PanelEntity, ConnectionEntity, ReadingEntity, TradeEntity, SnapshotEntity, CertificateEntity, IndexerStateEntity, EventEntity];
