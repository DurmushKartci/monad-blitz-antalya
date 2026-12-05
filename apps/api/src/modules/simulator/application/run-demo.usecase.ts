import { priceAt } from '../../../../../../packages/shared/src/price';
import { amount } from '../../../shared/kernel/units';
import { DomainError } from '../../../shared/kernel/errors';
import { ClockPort } from '../../clock/application/clock.port';
import { AssetReaderPort } from '../../asset/application/asset.port';
import { MarketReaderPort } from '../../market/application/market.port';
import { EventBus } from '../../realtime/application/event-bus.port';
import { productionWh } from '../domain/solar-curve';
import { balancedConsumptionWh, dailyProductionWh, demandWeight } from '../domain/consumption-profile';
import { PendingReadings, PendingReading } from '../domain/pending-readings.port';
import { SystemWriterPort } from './simulator.port';
import { DemoRunner } from './pending.port';
export interface AutomationPort { execute(onFailure?: (name: string, error: unknown) => void, marketId?: string): Promise<void>; }
export class RunDemo implements DemoRunner {
    private lastSlot = -1;
    private settling = false;
    private lastWindow = -1;
    constructor(private readonly clock: ClockPort, private readonly pending: PendingReadings, private readonly assets: AssetReaderPort,
        private readonly markets: MarketReaderPort, private readonly writer: SystemWriterPort, private readonly automation: AutomationPort,
        private readonly bus: EventBus, private readonly settleSeconds = 30, private readonly now = () => Date.now(),
        private readonly failure: (name: string, error: unknown) => void = () => undefined) {}
    async tick() {
        if (!this.clock.running) return;
        const clock = this.clock.snapshot();
        if (clock.slot === this.lastSlot) return;
        const visibleMarkets = await this.markets.list();
        const marketIds = new Set(visibleMarkets.map(m => m.id));
        const [allPanels, allConnections] = await Promise.all([this.assets.panels({ approved: true }), this.assets.connections({ approved: true })]);
        const panels = allPanels.filter(p => marketIds.has(p.marketId));
        const connections = allConnections.filter(c => marketIds.has(c.marketId));
        if (!this.clock.running) return;
        const window = Math.floor(this.now() / 1000 / this.settleSeconds);
        const hour = new Date(clock.demoTime).getUTCHours() + new Date(clock.demoTime).getUTCMinutes() / 60;
        const row = (kind: PendingReading['kind'], source: typeof panels[number] | typeof connections[number], wh: number): PendingReading =>
            ({ id: `pending:${kind}:${source.id}:${window}`, kind, sourceId: source.id, marketId: source.marketId, userId: source.userId, window, wh, state: 'pending' });
        const totals = new Map<string, { production: number; weight: number }>();
        for (const market of visibleMarkets) totals.set(market.id, { production: 0, weight: 0 });
        for (const panel of panels) totals.get(panel.marketId)!.production += dailyProductionWh(panel.capacityKwp);
        for (const conn of connections) totals.get(conn.marketId)!.weight += demandWeight(conn.kind);
        await this.pending.append([
            ...panels.map(panel => row('production', panel, productionWh(panel.capacityKwp, hour, 0.25, 0.9))),
            ...connections.map(conn => row('consumption', conn, balancedConsumptionWh(conn.kind, hour, totals.get(conn.marketId)!.production, totals.get(conn.marketId)!.weight)))
        ].filter(r => r.wh > 0));
        this.lastSlot = clock.slot;
        const pending = await this.pending.list();
        const markets = (await this.markets.list()).map(market => {
            let projectedSupplyWh = market.supplyWh;
            for (const panel of panels.filter(p => p.marketId === market.id && p.rule.mode === 'auto')) {
                if (BigInt(Math.round(priceAt(projectedSupplyWh, market) * 1e18)) < BigInt(panel.rule.minPrice.wei)) continue;
                const wh = pending.filter(r => r.kind === 'production' && r.sourceId === panel.id).reduce((sum, r) => sum + r.wh, 0);
                projectedSupplyWh += Math.floor(wh * panel.rule.sellPercent / 100);
            }
            return { id: market.id, chainPrice: market.currentPrice, projectedPrice: amount(BigInt(Math.round(priceAt(projectedSupplyWh, market) * 1e18))), chainSupplyWh: market.supplyWh, projectedSupplyWh };
        });
        const at = new Date(this.now()).toISOString();
        await this.pending.project(markets.map(m => ({ id: m.id, supplyWh: m.projectedSupplyWh, price: m.projectedPrice, at, demoTime: clock.demoTime })));
        this.bus.publish({ id: `tick:${this.now()}:${clock.slot}`, type: 'tick', at, marketId: '', data: { clock, markets } });
    }
    async settle() {
        if (!this.clock.running || this.settling) return;
        const window = Math.floor(this.now() / 1000 / this.settleSeconds);
        if (window === this.lastWindow) return;
        this.settling = true;
        try {
            this.lastWindow = window;
            const batches = await this.pending.batches(window);
            const active = new Set((await this.markets.list()).map(m => m.id));
            // Finish one market and cover its shortfall before writing the next market's meters.
            // Slow RPCs must not postpone all autoBuys behind every market's complete batch.
            for (const marketId of active) {
                const marketBatches = batches.filter(b => b.marketId === marketId);
                for (const batch of marketBatches) {
                    if (!this.clock.running) break;
                    try {
                        await this.writer.send('METER', batch.kind === 'production' ? 'recordProduction' : 'recordConsumption', [BigInt(batch.sourceId), BigInt(batch.window), BigInt(batch.wh)]);
                        await this.pending.complete(batch.id);
                    } catch (error) {
                        if (error instanceof DomainError && error.code === 'DUPLICATE_SLOT') await this.pending.complete(batch.id);
                        else this.failure(batch.kind, error);
                    }
                }
                if (this.clock.running && marketBatches.length > 0) await this.automation.execute(this.failure, marketId);
            }
        } finally { this.settling = false; }
    }
}
