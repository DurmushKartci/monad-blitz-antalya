import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { ChainService } from './chain/chain.service';
import { ConnectionEntity, IndexerStateEntity, MarketEntity, PanelEntity, ReadingEntity, TradeEntity, UserEntity } from './entities';
import { ProjectionService } from './projection';
import { enabled } from './config';
import { Address } from 'viem';
import { In } from 'typeorm';
import { DEMO_EMAILS } from './demo';
import { contractErrorName } from './errors';
export function productionWh(capacityKwp: number, hour: number, slotHours: number, cloud: number): number {
  const sun = hour >= 6 && hour <= 20 ? Math.sin(Math.PI * (hour - 6) / 14) : 0;
  return Math.max(0, Math.round(capacityKwp * 1000 * sun * slotHours * cloud));
}
export function consumptionWh(kind: string, hour: number, slotHours: number): number {
  const peak = (center: number, width: number) => Math.exp(-(((hour - center) / width) ** 2));
  const watts = kind === 'facility' ? 8000 : kind === 'shop' ? 1800 : 350;
  return Math.round(watts * (0.4 + peak(8, 2) + 1.4 * peak(19, 3)) * slotHours);
}
@Injectable()
export class RuntimeService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RuntimeService.name);
  private timer?: NodeJS.Timeout;
  private running?: Promise<void>;
  private stopping = false;
  private sent = 0;
  private gasWei = 0n;
  constructor(private readonly db: DataSource, private readonly chain: ChainService, private readonly projection: ProjectionService) {}
  onModuleInit() {
    if (enabled('SIMULATOR_ENABLED') || enabled('AUTOMATION_ENABLED')) {
      const seconds = Number(process.env.SLOT_SECONDS || 10), minutes = Number(process.env.DEMO_DAY_MINUTES || 16);
      if (!Number.isFinite(seconds) || seconds < 1 || !Number.isFinite(minutes) || minutes <= 0) throw new Error('Demo süreleri pozitif olmalı.');
      this.timer = setInterval(() => {
        if (!this.running && !this.stopping) this.running = this.tick().catch(() => this.logger.warn('Demo dilimi tamamlanamadı; sonraki dilimde devam edilecek.')).finally(() => { this.running = undefined; });
      }, seconds * 1000);
    }
  }
  async onModuleDestroy() { this.stopping = true; if (this.timer) clearInterval(this.timer); await this.running; }
  async tick() {
    await this.projection.syncTo(await this.chain.client.getBlockNumber());
    const [sent, gas] = [this.sent, this.gasWei];
    if (enabled('SIMULATOR_ENABLED')) await this.simulate();
    if (enabled('AUTOMATION_ENABLED')) await this.automate();
    if (this.sent > sent) this.logger.log(`Toplam ${this.sent} sistem işlemi, gaz ${Number(this.gasWei) / 1e18} MON (bu dilim: ${this.sent - sent} işlem, ${Number(this.gasWei - gas) / 1e18} MON, otomasyon dahil).`);
  }
  /** Only seed users are metered so testnet gas stays bounded. */
  private async demoUserIds(): Promise<string[]> {
    return (await this.db.getRepository(UserEntity).findBy({ email: In(DEMO_EMAILS) })).map(user => user.id);
  }
  private async send(role: 'METER' | 'AUTOMATION', name: string, args: readonly unknown[], label: string): Promise<boolean> {
    try {
      const result = await this.chain.systemWrite(role, name, args);
      // Monad bills the gas limit, not gasUsed.
      const tx = await this.chain.client.getTransaction({ hash: result.receipt.transactionHash }).catch(() => undefined);
      this.sent++; this.gasWei += (tx?.gas ?? result.receipt.gasUsed) * result.receipt.effectiveGasPrice;
      await this.projection.syncTo(result.receipt.blockNumber);
      return true;
    } catch (error) { this.logger.warn(`${label}: ${name} reddedildi (${contractErrorName(error) ?? (error as Error)?.name ?? 'ağ'}).`); return false; }
  }
  private async simulate() {
    const slotsPerDay = Math.round(Number(process.env.DEMO_DAY_MINUTES || 16) * 60 / Number(process.env.SLOT_SECONDS || 10));
    const state = await this.db.getRepository(IndexerStateEntity).findOneBy({ id: 'simulator_slot' });
    // First run starts a fresh demo day at 07:00 so production is visible immediately.
    const fresh = BigInt(Math.ceil(Date.now() / 900000 / slotsPerDay) * slotsPerDay + Math.round(slotsPerDay * 7 / 24));
    const slot = state ? BigInt(state.lastBlock) + 1n : fresh;
    await this.db.getRepository(IndexerStateEntity).save({ id: 'simulator_slot', lastBlock: String(slot) });
    const hour = (Number(slot) % slotsPerDay) / slotsPerDay * 24, slotHours = 24 / slotsPerDay;
    const userIds = await this.demoUserIds();
    if (!userIds.length) return;
    for (const panel of await this.db.getRepository(PanelEntity).findBy({ approved: true, userId: In(userIds) })) {
      if (this.stopping) return;
      const wh = productionWh(panel.capacityKwp, hour, slotHours, 0.8 + Math.random() * 0.2);
      if (wh > 0) await this.send('METER', 'recordProduction', [BigInt(panel.chainId), slot, BigInt(wh)], `Panel ${panel.id}`);
    }
    for (const connection of await this.db.getRepository(ConnectionEntity).findBy({ approved: true, userId: In(userIds) })) {
      if (this.stopping) return;
      const wh = consumptionWh(connection.kind, hour, slotHours);
      await this.send('METER', 'recordConsumption', [BigInt(connection.chainId), slot, BigInt(wh)], `Bağlantı ${connection.id}`);
    }
    this.logger.log(`Dilim ${slot} (demo saat ${hour.toFixed(1)}) işlendi.`);
  }
  /** autoBuy within on-chain limits: shortfall (ModeLimit), UTC-day budget/target, deposit, pool supply. */
  private async automate() {
    const day = BigInt(Math.floor(Date.now() / 86400000));
    for (const connection of await this.db.getRepository(ConnectionEntity).findBy({ approved: true })) {
      if (this.stopping || connection.rule.mode === 'off') continue;
      const user = await this.db.getRepository(UserEntity).findOneBy({ id: connection.userId });
      const market = await this.db.getRepository(MarketEntity).findOneBy({ id: connection.marketId });
      if (!user || !market) continue;
      try {
        const connId = BigInt(connection.chainId), marketId = BigInt(market.chainId);
        // Sequential reads keep the public RPC under its rate limit.
        const read = <T>(name: string, args: readonly unknown[]) => this.chain.read(name, args) as Promise<T>;
        const price = await read<bigint>('price', [marketId]);
        if (price === 0n || price > BigInt(connection.rule.maxPrice.wei)) continue;
        const shortfall = connection.rule.mode === 'consumption' ? await read<bigint>('outstandingShortfall', [connId]) : 0n;
        const bought = connection.rule.mode === 'daily_target' ? await read<bigint>('dailyBoughtWh', [connId, day]) : 0n;
        const need = connection.rule.mode === 'consumption' ? shortfall : BigInt(connection.rule.dailyTargetWh) - bought;
        if (need <= 0n) continue;
        const pool = await read<readonly bigint[]>('pools', [marketId]);
        if (pool[0] === 0n) continue;
        const deposit = await read<bigint>('deposits', [user.wallet as Address]), spent = await read<bigint>('dailySpent', [connId, day]);
        const budget = BigInt(connection.rule.dailyBudget.wei) - spent;
        const available = budget < deposit ? budget : deposit;
        const quantity = [need, pool[0], available * 1000n / price].reduce((a, b) => (a < b ? a : b));
        if (quantity <= 0n || price * quantity / 1000n === 0n) continue;
        await this.send('AUTOMATION', 'autoBuy', [user.wallet, connId, quantity], `Bağlantı ${connection.id}`);
      } catch (error) { this.logger.warn(`Bağlantı ${connection.id}: otomatik alım okunamadı (${contractErrorName(error) ?? (error as Error)?.name ?? 'ağ'}).`); }
    }
  }
}
