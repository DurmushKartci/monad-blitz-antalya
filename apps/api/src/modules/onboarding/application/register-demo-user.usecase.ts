import type * as Api from '../../../../../../packages/shared/src/api';
import type { AssetReaderPort } from '../../asset/application/asset.port';
import type { RegisterPanel } from '../../asset/application/register-panel.usecase';
import type { RegisterConnection } from '../../asset/application/register-connection.usecase';
import type { RegisterUser } from '../../identity/application/register-user.usecase';
import type { MarketReaderPort } from '../../market/application/market.port';
import type { BudgetDepositor } from '../../trading/application/trading.port';
import { amount } from '../../../shared/kernel/units';
import { Clock } from '../../../shared/kernel/clock';
import { HistoryStore } from '../domain/history.port';
import { buildHistory, demoCapacity } from '../domain/demo-history';
export class RegisterDemoUser {
    constructor(private readonly register: Pick<RegisterUser, 'execute'>, private readonly markets: MarketReaderPort,
        private readonly panels: Pick<RegisterPanel, 'execute'>, private readonly connections: Pick<RegisterConnection, 'execute'>,
        private readonly deposit: BudgetDepositor, private readonly assets: AssetReaderPort, private readonly history: HistoryStore, private readonly clock: Clock) {}
    async execute(input: Api.RegisterRequest) {
        const result = await this.register.execute(input);
        if (result.gasTopup.status !== 'success') return { ...result, onboarding: { status: 'skipped' as const } };
        const user = { id: result.user.id, wallet: result.user.walletAddress };
        try {
            const market = await this.markets.get(input.marketId || '3');
            const panel = (await this.panels.execute(user, { marketId: market.id, name: 'Çatı panelim', capacityKwp: demoCapacity(user.id),
                rule: { mode: 'auto', sellPercent: 70, minPrice: market.floor } })).panel;
            const connection = (await this.connections.execute(user, { marketId: market.id, name: 'Ev', kind: 'home', rule: {
                mode: 'consumption', maxPrice: market.cap, dailyBudget: amount(50000000000000000n), deposit: amount(0n), dailyTargetWh: 0 } })).connection;
            await this.deposit.execute(user, { connectionId: connection.id, amount: amount(20000000000000000n) });
            await this.history.save(user.id, buildHistory(result.user, panel, connection, market, this.clock.now()));
            return { ...result, onboarding: { status: 'success' as const, panelId: panel.id, connectionId: connection.id } };
        } catch { return { ...result, onboarding: { status: 'failed' as const } }; }
    }
    /** Existing assets only; no signing, funding, or other chain operations. */
    async backfill(user: { id: string; name: string; walletAddress: string }) {
        const panels = await this.assets.panels({ userId: user.id }), connections = await this.assets.connections({ userId: user.id });
        const active = new Set((await this.markets.list()).map(m => m.id));
        const panel = panels.find(p => active.has(p.marketId) && connections.some(c => c.marketId === p.marketId));
        const connection = connections.find(c => c.marketId === panel?.marketId);
        if (!panel || !connection) throw new Error('Aynı pazarda panel ve bağlantı gerekli.');
        const market = await this.markets.get(panel.marketId);
        await this.history.save(user.id, buildHistory(user, panel, connection, market, this.clock.now()));
    }
}
