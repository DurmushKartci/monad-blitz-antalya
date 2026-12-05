import { Injectable, OnModuleDestroy, OnModuleInit, Logger } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { Subject, Observable, Subscriber } from 'rxjs';
import { MessageEvent } from '@nestjs/common';
import { Address } from 'viem';
import { amount, ChainEvent, ChainService, txRef } from './chain/chain.service';
import { CertificateEntity, ConnectionEntity, EventEntity, IndexerStateEntity, MarketEntity, PanelEntity, ReadingEntity, SnapshotEntity, TradeEntity, UserEntity, WalletBudgetEntity } from './entities';
import { enabled } from './config';
import { publicUser } from './auth';
import type { BuyRule, PublicUser, SellRule, PoolShare } from '../../../packages/shared/src/types';
import type { ServerEvent } from '../../../packages/shared/src/events';
export const defaultSell = (): SellRule => ({ mode: 'manual', sellPercent: 0, minPrice: amount(0n) });
export const defaultBuy = (): BuyRule => ({ mode: 'off', maxPrice: amount(0n), dailyBudget: amount(0n), deposit: amount(0n), dailyTargetWh: 0 });
const kinds = ['site', 'apartman', 'fabrika', 'osb'] as const;
const connectionKinds = ['home', 'shop', 'facility'] as const;
export function safeNumber(value: bigint | number | string): number {
  const result = Number(value);
  if (!Number.isSafeInteger(result) || result < 0) throw new Error('Zincir sayısı güvenli tamsayı değil.');
  return result;
}
@Injectable()
export class ProjectionService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(ProjectionService.name);
  readonly live = new Subject<ServerEvent>();
  private timer?: NodeJS.Timeout;
  private serial: Promise<unknown> = Promise.resolve();
  private stopping = false;
  constructor(private readonly db: DataSource, readonly chain: ChainService) {}
  onModuleInit() {
    if (enabled('INDEXER_ENABLED')) {
      void this.tick();
      this.timer = setInterval(() => void this.tick(), 1000);
    }
  }
  async onModuleDestroy() { this.stopping = true; if (this.timer) clearInterval(this.timer); await this.serial.catch(() => undefined); this.live.complete(); }
  private polling = false;
  async tick() {
    if (this.polling || this.stopping) return;
    this.polling = true;
    try { await this.syncTo(await this.chain.client.getBlockNumber()); }
    catch { this.logger.warn('İndeksleme tamamlanamadı; kayıtlı bloktan tekrar denenecek.'); }
    finally { this.polling = false; }
  }
  syncTo(block: bigint): Promise<void> {
    const next = this.serial.catch(() => undefined).then(() => this.syncBlocks(block));
    this.serial = next;
    return next;
  }
  private async syncBlocks(target: bigint) {
    const cursorId = `chain:${this.chain.chain.id}:${this.chain.address.toLowerCase()}`;
    const state = await this.db.getRepository(IndexerStateEntity).findOneBy({ id: cursorId });
    let from = state ? BigInt(state.lastBlock) + 1n : this.chain.deployBlock;
    while (from <= target && !this.stopping) {
      let to = from + 99n < target ? from + 99n : target;
      let logs: Awaited<ReturnType<typeof this.chain.client.getLogs>>;
      for (;;) {
        try { logs = await this.chain.client.getLogs({ address: this.chain.address, fromBlock: from, toBlock: to }); break; }
        catch (error) { if (to === from) throw error; to = from + (to - from) / 2n; }
      }
      const events = logs!.map(log => this.chain.decode(log)).filter((e): e is ChainEvent => !!e)
        .sort((a, b) => a.blockNumber === b.blockNumber ? a.logIndex - b.logIndex : a.blockNumber < b.blockNumber ? -1 : 1);
      const timestamps = new Map<string, string>();
      for (const event of events) if (!timestamps.has(String(event.blockNumber))) {
        const block = await this.chain.client.getBlock({ blockNumber: event.blockNumber });
        timestamps.set(String(event.blockNumber), new Date(Number(block.timestamp) * 1000).toISOString());
      }
      const published: ServerEvent[] = [];
      await this.db.transaction(async manager => {
        for (const event of events) {
          const message = await this.project(manager, event, timestamps.get(String(event.blockNumber))!);
          if (message) {
            await manager.save(EventEntity, { id: message.id, blockNumber: String(event.blockNumber), logIndex: event.logIndex, marketId: message.marketId, event: message });
            published.push(message);
          }
        }
        await manager.save(IndexerStateEntity, { id: cursorId, lastBlock: String(to) });
      });
      published.forEach(event => this.live.next(event));
      from = to + 1n;
    }
  }
  async identity(manager: EntityManager, wallet: string): Promise<PublicUser> {
    const user = await manager.findOneBy(UserEntity, { wallet: wallet.toLowerCase() });
    return user ? publicUser(user) : { id: wallet.toLowerCase(), name: 'Zincir kullanıcısı', walletAddress: wallet };
  }
  private async project(db: EntityManager, event: ChainEvent, at: string): Promise<ServerEvent | undefined> {
    const a = event.args, id = `${event.blockNumber}:${event.logIndex}`, marketId = String(a.marketId ?? ''), tx = txRef(event.transactionHash);
    const envelope = (type: ServerEvent['type'], data: unknown): ServerEvent => ({ id, type, marketId, at, data } as ServerEvent);
    switch (event.eventName) {
      case 'MarketCreated': {
        let fields = a;
        if (fields.refPricePerKwh === undefined) fields = { ...a, ...await this.marketFields(BigInt(marketId), event.blockNumber) };
        const market = { id: marketId, chainId: marketId, name: String(fields.name), kind: kinds[Number(fields.kind)], manager: await this.identity(db, fields.manager), refPrice: amount(fields.refPricePerKwh), refSupplyWh: safeNumber(fields.refSupplyWh), floor: amount(fields.floorPerKwh), cap: amount(fields.capPerKwh), supplyWh: 0, currentPrice: amount(fields.capPerKwh), updatedAt: at };
        await db.upsert(MarketEntity, market, ['id']); break;
      }
      case 'PanelRegistered': {
        const panelId = String(a.panelId), owner = await this.identity(db, a.owner);
        await db.upsert(PanelEntity, { id: panelId, chainId: panelId, userId: owner.id, marketId, name: `Panel ${panelId}`, capacityKwp: safeNumber(a.capacityW) / 1000, meterAddress: process.env.METER_ADDRESS || (process.env.METER_PRIVATE_KEY ? (await import('viem/accounts')).privateKeyToAccount(process.env.METER_PRIVATE_KEY as `0x${string}`).address : '0x0000000000000000000000000000000000000000'), approved: true, rule: defaultSell() }, ['id']); break;
      }
      case 'ConnectionRegistered': {
        const connectionId = String(a.connId ?? a.connectionId), owner = await this.identity(db, a.owner);
        const budget = await db.findOneBy(WalletBudgetEntity, { wallet: owner.walletAddress.toLowerCase() });
        await db.upsert(ConnectionEntity, { id: connectionId, chainId: connectionId, userId: owner.id, marketId, name: `Bağlantı ${connectionId}`, kind: connectionKinds[Number(a.kind)], approved: true, rule: { ...defaultBuy(), deposit: amount(budget?.amountWei || '0') } }, ['id']); break;
      }
      case 'SellRuleSet': {
        const panel = await db.findOneByOrFail(PanelEntity, { chainId: String(a.panelId) });
        panel.rule = { mode: a.automatic ? 'auto' : 'manual', sellPercent: Number(a.sellBps) / 100, minPrice: amount(a.minPricePerKwh) };
        await db.save(panel); break;
      }
      case 'BuyRuleSet': {
        const conn = await db.findOneByOrFail(ConnectionEntity, { chainId: String(a.connId ?? a.connectionId) });
        conn.rule = { mode: (['off', 'consumption', 'daily_target'] as const)[Number(a.mode)], maxPrice: amount(a.maxPricePerKwh), dailyBudget: amount(a.dailyBudgetWei), dailyTargetWh: safeNumber(a.dailyTargetWh), deposit: conn.rule.deposit };
        await db.save(conn); break;
      }
      case 'Deposited': case 'Withdrawn': {
        const user = await this.identity(db, a.user ?? a.owner);
        const conns = await db.findBy(ConnectionEntity, { userId: user.id });
        // The chain owns one budget per wallet, shared by all its connections.
        const budget = await db.findOneBy(WalletBudgetEntity, { wallet: user.walletAddress.toLowerCase() });
        const value = BigInt(budget?.amountWei || '0') + (event.eventName === 'Deposited' ? 1n : -1n) * BigInt(a.amount);
        await db.save(WalletBudgetEntity, { wallet: user.walletAddress.toLowerCase(), amountWei: String(value) });
        for (const conn of conns) { conn.rule.deposit = amount(value); await db.save(conn); }
        break;
      }
      case 'Produced': case 'Consumed': {
        const production = event.eventName === 'Produced';
        const sourceId = String(production ? a.panelId : a.connId ?? a.connectionId);
        const reading: ReadingEntity = db.create(ReadingEntity, { id, kind: production ? 'production' : 'consumption', sourceId, marketId, slot: new Date(Number(a.slot) * 15 * 60000).toISOString(), wh: safeNumber(a.wh), tx, blockNumber: String(event.blockNumber), shortfallWh: production ? 0 : safeNumber(a.shortfallWh), handled: false });
        await db.save(reading);
        const { shortfallWh: _s, handled: _h, ...dto } = reading;
        return envelope(production ? 'production' : 'consumption', dto);
      }
      case 'Bought': {
        const buyer = await this.identity(db, a.buyer), connId = String(a.connId ?? a.connectionId ?? 0);
        const trade = { id, marketId, buyer, wh: safeNumber(a.wh), unitPrice: amount(a.unitPrice), total: amount(a.cost), isAuto: Boolean(a.isAuto), at, tx, connectionId: connId === '0' ? null : connId };
        await db.save(TradeEntity, trade);
        if (trade.isAuto) {
          const conns = await db.findBy(ConnectionEntity, { userId: buyer.id });
          const budget = await db.findOneBy(WalletBudgetEntity, { wallet: buyer.walletAddress.toLowerCase() });
          const value = BigInt(budget?.amountWei || '0') - BigInt(a.cost);
          await db.save(WalletBudgetEntity, { wallet: buyer.walletAddress.toLowerCase(), amountWei: String(value) });
          for (const conn of conns) { conn.rule.deposit = amount(value); await db.save(conn); }
          const pending = await db.find(ReadingEntity, { where: { sourceId: connId, kind: 'consumption', handled: false }, order: { slot: 'ASC' } });
          let remaining = trade.wh;
          for (const reading of pending) {
            const covered = Math.min(remaining, reading.shortfallWh);
            reading.shortfallWh -= covered; remaining -= covered;
            reading.handled = reading.shortfallWh === 0;
            await db.save(reading);
          }
        }
        const { connectionId: _c, ...dto } = trade;
        return envelope('trade', dto);
      }
      case 'PriceChanged': {
        const snapshot = { marketId, at, supplyWh: safeNumber(a.supplyWh), price: amount(a.pricePerKwh) };
        await db.save(SnapshotEntity, { id, ...snapshot });
        await db.update(MarketEntity, { id: marketId }, { supplyWh: snapshot.supplyWh, currentPrice: snapshot.price, updatedAt: at });
        return envelope('priceChanged', snapshot);
      }
      case 'CertificateIssued': {
        const owner = await this.identity(db, a.owner), connectionId = String(a.connId ?? a.connectionId ?? 0);
        // ERC-1155 is fungible: no fabricated attribution to particular panels.
        const certificate = { no: String(a.no), owner, marketId, connectionId: connectionId === '0' ? null : connectionId, wh: safeNumber(a.wh), issuedAt: at, tx, originReadings: [] };
        await db.save(CertificateEntity, certificate);
        return envelope('certificate', certificate);
      }
      case 'PoolDeposit': {
        const user = await this.identity(db, a.user);
        const poolShare = await this.share(user.id, a.user, marketId, event.blockNumber);
        return envelope('poolDeposit', { userId: user.id, wh: safeNumber(a.wh), poolShare, tx });
      }
      // Shortfall duplicates Consumed.shortfallWh; automation reads outstandingShortfall from chain.
      case 'Shortfall': case 'MeterSet': case 'AutomationSet': return undefined;
      case 'Claimed': {
        const user = await this.identity(db, a.user);
        return envelope('claim', { userId: user.id, amount: amount(a.amount), tx });
      }
    }
  }
  async marketFields(id: bigint, blockNumber?: bigint): Promise<Record<string, any>> {
    const result = await this.chain.read('markets', [id], blockNumber);
    const abi = this.chain.abi.find((item: any) => item.type === 'function' && item.name === 'markets') as any;
    const outputs = abi?.outputs || [];
    if (!Array.isArray(result)) return result;
    if (outputs.length === 1 && outputs[0].components) return Object.fromEntries(outputs[0].components.map((field: any, i: number) => [field.name, result[i]]));
    return Object.fromEntries(outputs.map((field: any, i: number) => [field.name, result[i]]));
  }
  /** Pool share from positions/pools; a position from an emptied pool epoch holds no live shares. */
  async share(userId: string, wallet: Address, marketId: string, block?: bigint): Promise<PoolShare> {
    const id = BigInt(marketId);
    const [position, pool, claimable] = await Promise.all([
      this.chain.read('positions', [id, wallet], block), this.chain.read('pools', [id], block), this.chain.read('claimable', [id, wallet], block),
    ]) as [readonly bigint[], readonly bigint[], bigint];
    const [posEpoch, shares] = position, [, totalShares, poolEpoch] = pool;
    return { userId, marketId, shares: String(posEpoch === poolEpoch ? shares : 0n), totalShares: String(totalShares), claimableIncome: amount(claimable) };
  }
  events(marketId?: string, lastId?: string): Observable<MessageEvent> {
    return new Observable((subscriber: Subscriber<MessageEvent>) => {
      let replaying = true, closed = false;
      const queued: ServerEvent[] = [], seen = new Set<string>();
      const send = (event: ServerEvent) => {
        if (closed || (marketId && event.marketId !== marketId) || seen.has(event.id)) return;
        seen.add(event.id);
        subscriber.next({ id: event.id, type: event.type, data: event });
      };
      const live = this.live.subscribe(event => replaying ? queued.push(event) : send(event));
      const replay = async () => {
        if (lastId && /^\d+:\d+$/.test(lastId)) {
          let [block, index] = lastId.split(':');
          for (;;) {
            if (closed) return;
            const query = this.db.getRepository(EventEntity).createQueryBuilder('e')
              .where('(e.block_number::numeric > :block OR (e.block_number::numeric = :block AND e.log_index > :index))', { block, index })
              .orderBy('e.block_number::numeric', 'ASC').addOrderBy('e.log_index', 'ASC').limit(500);
            if (marketId) query.andWhere('e.market_id = :marketId', { marketId });
            const rows = await query.getMany();
            rows.forEach(row => send(row.event));
            if (rows.length < 500) break;
            [block, index] = rows[rows.length - 1].id.split(':');
          }
        }
        replaying = false; queued.forEach(send);
      };
      void replay().catch(() => subscriber.error(new Error('Olay akışı okunamadı.')));
      return () => { closed = true; live.unsubscribe(); };
    });
  }
}
