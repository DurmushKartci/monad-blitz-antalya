import { Injectable } from '@nestjs/common';
import { DataSource, MoreThanOrEqual } from 'typeorm';
import { Address, Hex } from 'viem';
import * as Api from '../../../packages/shared/src/api';
import type { BuyRule, SellRule, MarketBalance, PoolShare } from '../../../packages/shared/src/types';
import { CertificateEntity, ConnectionEntity, MarketEntity, PanelEntity, ReadingEntity, SnapshotEntity, TradeEntity, UserEntity } from './entities';
import { amount, ChainResult, ChainService } from './chain/chain.service';
import { ProjectionService, safeNumber } from './projection';
import { decryptKey } from './crypto';
import { fail, chainFailure } from './errors';
import { userDto } from './auth';
import { BuyDto, ConnectionDto, FundsDto, PanelDto, RetireDto, SellDto } from './dto';
export const readingDto = ({ shortfallWh: _s, handled: _h, ...reading }: ReadingEntity) => reading;
export const tradeDto = ({ connectionId: _c, ...trade }: TradeEntity) => trade;
export const snapshotDto = ({ id: _id, ...snapshot }: SnapshotEntity) => snapshot;
const sellRule = (rule: SellRule): SellRule => ({ mode: rule.mode, sellPercent: rule.sellPercent, minPrice: amount(rule.minPrice.wei) });
const buyRule = (rule: BuyRule, deposit = amount(0n)): BuyRule => ({ mode: rule.mode, maxPrice: amount(rule.maxPrice.wei), dailyBudget: amount(rule.dailyBudget.wei), dailyTargetWh: rule.dailyTargetWh, deposit });
@Injectable()
export class ApiService {
  constructor(private readonly db: DataSource, private readonly chain: ChainService, private readonly projection: ProjectionService) {}
  async markets(): Promise<Api.MarketsResponse> { return { markets: await this.db.getRepository(MarketEntity).find({ order: { id: 'ASC' } }) }; }
  async marketEntity(id: string): Promise<MarketEntity> {
    const market = await this.db.getRepository(MarketEntity).findOneBy({ id });
    if (!market) fail('MARKET_NOT_FOUND', 'Pazar bulunamadı.', 404);
    return market;
  }
  async history(id: string, range = '24h'): Promise<Api.PriceHistoryResponse> {
    await this.marketEntity(id);
    if (range !== '24h') fail('INVALID_RANGE', 'Yalnız 24h aralığı destekleniyor.');
    const points = await this.db.getRepository(SnapshotEntity).find({ where: { marketId: id, at: MoreThanOrEqual(new Date(Date.now() - 86400000).toISOString()) }, order: { at: 'ASC' }, take: 2000 });
    return { marketId: id, range: '24h', points: points.map(snapshotDto) };
  }
  async market(id: string): Promise<Api.MarketResponse> {
    const [market, panels, connections, history, trades] = await Promise.all([
      this.marketEntity(id), this.db.getRepository(PanelEntity).findBy({ marketId: id }), this.db.getRepository(ConnectionEntity).findBy({ marketId: id }), this.history(id),
      this.db.getRepository(TradeEntity).find({ where: { marketId: id }, order: { at: 'DESC' }, take: 30 }),
    ]);
    return { market, panels, connections, priceHistory: history.points, recentTrades: trades.map(tradeDto) };
  }
  async certificate(no: string): Promise<Api.CertificateResponse> {
    const certificate = await this.db.getRepository(CertificateEntity).findOneBy({ no });
    if (!certificate) fail('CERTIFICATE_NOT_FOUND', 'Sertifika bulunamadı.', 404);
    return { certificate };
  }
  async balance(user: UserEntity, market: MarketEntity): Promise<MarketBalance> {
    try { return { marketId: market.id, wh: safeNumber(await this.chain.read('balanceOf', [user.wallet, BigInt(market.chainId)])) }; }
    catch (error) { return chainFailure(error); }
  }
  async share(user: UserEntity, market: MarketEntity): Promise<PoolShare> {
    try { return await this.projection.share(user.id, user.wallet as Address, market.chainId); }
    catch (error) { return chainFailure(error); }
  }
  async user(id: string, user: UserEntity): Promise<Api.UserResponse> {
    if (id !== user.id) fail('FORBIDDEN', 'Yalnız kendi hesabınızı görebilirsiniz.', 403);
    const [panels, connections, markets] = await Promise.all([this.db.getRepository(PanelEntity).findBy({ userId: id }), this.db.getRepository(ConnectionEntity).findBy({ userId: id }), this.db.getRepository(MarketEntity).find()]);
    const sourceIds = [...panels, ...connections].map(item => item.id);
    const readings = sourceIds.length ? await this.db.getRepository(ReadingEntity).createQueryBuilder('r')
      .where('(r.kind = :production AND r.source_id IN (:...panels)) OR (r.kind = :consumption AND r.source_id IN (:...connections))', { production: 'production', consumption: 'consumption', panels: panels.map(p => p.id).concat(''), connections: connections.map(c => c.id).concat('') })
      .orderBy('r.slot', 'DESC').take(100).getMany() : [];
    const recentTrades = await this.db.getRepository(TradeEntity).createQueryBuilder('t').where("t.buyer ->> 'id' = :id", { id }).orderBy('t.at', 'DESC').take(30).getMany();
    const certificates = await this.db.getRepository(CertificateEntity).createQueryBuilder('c').where("c.owner ->> 'id' = :id", { id }).orderBy('c.issued_at', 'DESC').take(100).getMany();
    const balances = await Promise.all(markets.map(market => this.balance(user, market)));
    const poolShares = await Promise.all(markets.map(market => this.share(user, market)));
    return { user: userDto(user), panels, connections, balances, poolShares, recentTrades: recentTrades.map(tradeDto), readings: readings.map(readingDto), certificates };
  }
  private async key(user: UserEntity): Promise<Hex> {
    const privateUser = await this.db.getRepository(UserEntity).createQueryBuilder('u').addSelect('u.encryptedKey').where('u.id = :id', { id: user.id }).getOneOrFail();
    return decryptKey(privateUser.encryptedKey) as Hex;
  }
  private async execute(user: UserEntity, name: string, args: readonly unknown[], value = 0n): Promise<ChainResult> {
    const result = await this.chain.write(await this.key(user), name, args, value);
    await this.projection.syncTo(result.receipt.blockNumber);
    return result;
  }
  async ownedPanel(id: string, user: UserEntity) {
    const panel = await this.db.getRepository(PanelEntity).findOneBy({ id });
    if (!panel) fail('PANEL_NOT_FOUND', 'Panel bulunamadı.', 404);
    if (panel.userId !== user.id) fail('FORBIDDEN', 'Bu panel size ait değil.', 403);
    return panel;
  }
  async ownedConnection(id: string, user: UserEntity) {
    const connection = await this.db.getRepository(ConnectionEntity).findOneBy({ id });
    if (!connection) fail('CONNECTION_NOT_FOUND', 'Bağlantı noktası bulunamadı.', 404);
    if (connection.userId !== user.id) fail('FORBIDDEN', 'Bu bağlantı noktası size ait değil.', 403);
    return connection;
  }
  async createPanel(user: UserEntity, input: PanelDto): Promise<Api.CreatePanelResponse> {
    const market = await this.marketEntity(input.marketId);
    const result = await this.execute(user, 'registerPanel', [BigInt(market.chainId), BigInt(Math.round(input.capacityKwp * 1000))]);
    const event = result.events.find(event => event.eventName === 'PanelRegistered');
    if (!event) fail('MISSING_CHAIN_EVENT', 'Panel kaydı zincirden doğrulanamadı.', 502);
    const id = String(event.args.panelId);
    await this.db.getRepository(PanelEntity).update({ id }, { name: input.name });
    const response = await this.panelRule(user, id, input.rule);
    return response;
  }
  async createConnection(user: UserEntity, input: ConnectionDto): Promise<Api.CreateConnectionResponse> {
    const market = await this.marketEntity(input.marketId);
    const result = await this.execute(user, 'registerConnection', [BigInt(market.chainId), ['home', 'shop', 'facility'].indexOf(input.kind)]);
    const event = result.events.find(event => event.eventName === 'ConnectionRegistered');
    if (!event) fail('MISSING_CHAIN_EVENT', 'Bağlantı kaydı zincirden doğrulanamadı.', 502);
    const id = String(event.args.connId ?? event.args.connectionId);
    await this.db.getRepository(ConnectionEntity).update({ id }, { name: input.name });
    return this.connectionRule(user, id, input.rule);
  }
  async panelRule(user: UserEntity, id: string, input: SellRule): Promise<Api.PanelRuleResponse> {
    const panel = await this.ownedPanel(id, user), rule = sellRule(input);
    const result = await this.execute(user, 'setSellRule', [BigInt(panel.chainId), rule.mode === 'auto', BigInt(Math.round(rule.sellPercent * 100)), BigInt(rule.minPrice.wei)]);
    return { tx: result.tx, panel: await this.ownedPanel(id, user) };
  }
  async connectionRule(user: UserEntity, id: string, input: BuyRule): Promise<Api.ConnectionRuleResponse> {
    const connection = await this.ownedConnection(id, user), rule = buyRule(input, connection.rule.deposit);
    const result = await this.execute(user, 'setBuyRule', [BigInt(connection.chainId), ['off', 'consumption', 'daily_target'].indexOf(rule.mode), BigInt(rule.maxPrice.wei), BigInt(rule.dailyBudget.wei), BigInt(rule.dailyTargetWh)]);
    return { tx: result.tx, connection: await this.ownedConnection(id, user) };
  }
  async buy(user: UserEntity, input: BuyDto): Promise<Api.BuyResponse> {
    const market = await this.marketEntity(input.marketId);
    const price: bigint = await this.chain.read('price', [BigInt(market.chainId)]);
    if (price > BigInt(input.maxUnitPrice.wei)) fail('PRICE_LIMIT', 'Güncel fiyat belirlediğiniz sınırı aşıyor.');
    const result = await this.execute(user, 'buy', [BigInt(market.chainId), BigInt(input.wh), BigInt(input.maxUnitPrice.wei)], BigInt(input.maxUnitPrice.wei) * BigInt(input.wh) / 1000n);
    const trade = await this.db.getRepository(TradeEntity).createQueryBuilder('t').where("t.tx ->> 'hash' = :hash", { hash: result.tx.hash }).getOneOrFail();
    return { tx: result.tx, trade: tradeDto(trade), balance: await this.balance(user, market) };
  }
  async sell(user: UserEntity, input: SellDto): Promise<Api.SellResponse> {
    const market = await this.marketEntity(input.marketId), result = await this.execute(user, 'sellFromWallet', [BigInt(market.chainId), BigInt(input.wh)]);
    return { tx: result.tx, poolShare: await this.share(user, market), balance: await this.balance(user, market) };
  }
  async claim(user: UserEntity, input: Api.ClaimRequest): Promise<Api.ClaimResponse> {
    const market = await this.marketEntity(input.marketId), result = await this.execute(user, 'claim', [BigInt(market.chainId)]);
    const event = result.events.find(event => event.eventName === 'Claimed');
    if (!event) fail('MISSING_CHAIN_EVENT', 'Gelir çekimi zincirden doğrulanamadı.', 502);
    return { tx: result.tx, amount: amount(event.args.amount), poolShare: await this.share(user, market) };
  }
  async funds(user: UserEntity, input: FundsDto, withdraw = false): Promise<Api.DepositResponse> {
    await this.ownedConnection(input.connectionId, user);
    const value = BigInt(input.amount.wei);
    if (value === 0n) fail('INVALID_AMOUNT', 'Tutar sıfırdan büyük olmalı.');
    const result = await this.execute(user, withdraw ? 'withdraw' : 'deposit', withdraw ? [value] : [], withdraw ? 0n : value);
    return { tx: result.tx, connection: await this.ownedConnection(input.connectionId, user) };
  }
  async retire(user: UserEntity, input: RetireDto): Promise<Api.RetireResponse> {
    const market = await this.marketEntity(input.marketId);
    if (input.connectionId) {
      const connection = await this.ownedConnection(input.connectionId, user);
      if (connection.marketId !== market.id) fail('MARKET_MISMATCH', 'Bağlantı başka bir pazarda.');
    }
    const result = await this.execute(user, 'retire', [BigInt(market.chainId), BigInt(input.wh)]);
    const event = result.events.find(event => event.eventName === 'CertificateIssued');
    if (!event) fail('MISSING_CHAIN_EVENT', 'Sertifika zincirden doğrulanamadı.', 502);
    return { tx: result.tx, certificate: (await this.certificate(String(event.args.no))).certificate, balance: await this.balance(user, market) };
  }
}
