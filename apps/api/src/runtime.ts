import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { ChainService } from './chain/chain.service';
import { ConnectionEntity, IndexerStateEntity, MarketEntity, PanelEntity, ReadingEntity, TradeEntity, UserEntity } from './entities';
import { ProjectionService } from './projection';
import { enabled } from './config';
import { Address } from 'viem';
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
    if (enabled('SIMULATOR_ENABLED')) await this.simulate();
    if (enabled('AUTOMATION_ENABLED')) await this.automate();
  }
  private async simulate() {
    const state = await this.db.getRepository(IndexerStateEntity).findOneBy({ id: 'simulator_slot' });
    const slot = state ? BigInt(state.lastBlock) + 1n : BigInt(Math.floor(Date.now() / 900000));
    await this.db.getRepository(IndexerStateEntity).save({ id: 'simulator_slot', lastBlock: String(slot) });
    const slotsPerDay = Number(process.env.DEMO_DAY_MINUTES || 16) * 60 / Number(process.env.SLOT_SECONDS || 10);
    const hour = (Number(slot) % slotsPerDay) / slotsPerDay * 24, slotHours = 24 / slotsPerDay;
    for (const panel of await this.db.getRepository(PanelEntity).findBy({ approved: true })) {
      if (this.stopping) return;
      const wh = productionWh(panel.capacityKwp, hour, slotHours, 0.8 + Math.random() * 0.2);
      if (wh === 0) continue;
      try { const result = await this.chain.systemWrite('METER', 'recordProduction', [BigInt(panel.chainId), slot, BigInt(wh)]); await this.projection.syncTo(result.receipt.blockNumber); }
      catch { this.logger.warn(`Panel ${panel.id}: üretim bildirimi reddedildi.`); }
    }
    for (const connection of await this.db.getRepository(ConnectionEntity).findBy({ approved: true })) {
      if (this.stopping) return;
      const wh = consumptionWh(connection.kind, hour, slotHours);
      try { const result = await this.chain.systemWrite('METER', 'recordConsumption', [BigInt(connection.chainId), slot, BigInt(wh)]); await this.projection.syncTo(result.receipt.blockNumber); }
      catch { this.logger.warn(`Bağlantı ${connection.id}: tüketim bildirimi reddedildi.`); }
    }
  }
  private async automate() {
    const today = new Date(); today.setUTCHours(0, 0, 0, 0);
    for (const connection of await this.db.getRepository(ConnectionEntity).findBy({ approved: true })) {
      if (this.stopping || connection.rule.mode === 'off') continue;
      const user = await this.db.getRepository(UserEntity).findOneBy({ id: connection.userId });
      const market = await this.db.getRepository(MarketEntity).findOneBy({ id: connection.marketId });
      if (!user || !market) continue;
      const pending = await this.db.getRepository(ReadingEntity).findBy({ sourceId: connection.id, kind: 'consumption', handled: false });
      const trades = await this.db.getRepository(TradeEntity).createQueryBuilder('t').where('t.connection_id = :id AND t.at >= :today', { id: connection.id, today: today.toISOString() }).getMany();
      const need = connection.rule.mode === 'consumption' ? pending.reduce((sum, reading) => sum + reading.shortfallWh, 0) : Math.max(0, connection.rule.dailyTargetWh - trades.reduce((sum, trade) => sum + trade.wh, 0));
      if (need <= 0) continue;
      try {
        const price = BigInt(await this.chain.read('price', [BigInt(market.chainId)]));
        if (price > BigInt(connection.rule.maxPrice.wei)) continue;
        const spent = trades.reduce((sum, trade) => sum + BigInt(trade.total.wei), 0n);
        const budget = BigInt(connection.rule.dailyBudget.wei) - spent;
        const deposit = BigInt(await this.chain.read('deposits', [user.wallet as Address]));
        const available = budget < deposit ? budget : deposit;
        const affordable = price === 0n ? BigInt(need) : available * 1000n / price;
        const wh = BigInt(Math.min(need, market.supplyWh));
        const quantity = wh < affordable ? wh : affordable;
        if (quantity <= 0n) continue;
        const result = await this.chain.systemWrite('AUTOMATION', 'autoBuy', [user.wallet, BigInt(connection.chainId), quantity]);
        await this.projection.syncTo(result.receipt.blockNumber);

      } catch { this.logger.warn(`Bağlantı ${connection.id}: otomatik alım kontrat tarafından reddedildi.`); }
    }
  }
}
