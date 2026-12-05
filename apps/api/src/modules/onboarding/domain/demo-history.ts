import type { Connection, Market, Panel, PublicUser } from '../../../../../../packages/shared/src/types';
import { DemoHistory } from './history.port';
function seed(text: string) { let n = 2166136261; for (const c of text) n = Math.imul(n ^ c.charCodeAt(0), 16777619); return n >>> 0; }
export function demoCapacity(userId: string) { return 3 + seed(userId) % 501 / 100; }
/** Completed UTC days only. All synthetic rows are explicit and have no chain reference. */
export function buildHistory(user: PublicUser, panel: Panel, connection: Connection, market: Market, now: Date): DemoHistory {
    const owner: PublicUser = { id: user.id, name: user.name, walletAddress: user.walletAddress };
    const history: DemoHistory = { readings: [], trades: [], certificates: [] };
    const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
    for (let day = 30; day >= 1; day--) {
        const start = today - day * 86400000, date = new Date(start).toISOString().slice(0, 10);
        const random = seed(user.id + date), cloudy = random % 4 === 0;
        const cloud = cloudy ? 0.2 + (random % 401) / 1000 : 0.75 + (random % 251) / 1000;
        let greenWh = 0;
        for (let slot = 0; slot < 96; slot++) {
            const hour = slot / 4, at = new Date(start + slot * 900000).toISOString();
            const sun = hour >= 6 && hour <= 20 ? Math.sin(Math.PI * (hour - 6) / 14) : 0;
            const production = Math.max(0, Math.round(panel.capacityKwp * 1000 * sun * 0.25 * cloud));
            const peak = (center: number, width: number) => Math.exp(-(((hour - center) / width) ** 2));
            const consumption = Math.round(panel.capacityKwp * 45 * (0.5 + peak(8, 2) + 1.4 * peak(19, 3)));
            const self = Math.min(production, consumption), bought = consumption - self;
            const prefix = `sim:${user.id}:${date}:${slot}`;
            for (const [kind, sourceId, wh] of [['production', panel.id, production], ['consumption', connection.id, consumption]] as const)
                history.readings.push({ id: `${prefix}:${kind}`, kind, sourceId, marketId: market.id, slot: at, wh,
                    tx: null, blockNumber: null, simulated: true, shortfallWh: kind === 'consumption' ? bought : 0, handled: true });
            if (bought > 0) {
                const fraction = 0.25 + 0.65 * (1 - sun), low = BigInt(market.floor.wei), high = BigInt(market.cap.wei);
                const wei = low + (high - low) * BigInt(Math.round(fraction * 1000)) / 1000n;
                const total = wei * BigInt(bought) / 1000n;
                history.trades.push({ id: `${prefix}:buy`, marketId: market.id, buyer: owner, connectionId: connection.id, wh: bought,
                    unitPrice: { wei: String(wei), mon: Number(wei) / 1e18 }, total: { wei: String(total), mon: Number(total) / 1e18 },
                    isAuto: true, at, tx: null, simulated: true });
            }
            greenWh += self + bought;
        }
        history.certificates.push({ no: `sim:${user.id}:${date}`, owner, marketId: market.id, connectionId: connection.id,
            wh: greenWh, issuedAt: new Date(start + 86399000).toISOString(), tx: null, simulated: true, originReadings: [] });
    }
    return history;
}
