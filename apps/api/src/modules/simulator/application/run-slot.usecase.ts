import { Clock } from '../../../shared/kernel/clock';
import type { AssetReaderPort as AssetReader } from '../../asset/application/asset.port';
import { UserDirectory } from '../../identity/application/user-directory.port';
import { consumptionWh } from '../domain/consumption-profile';
import { DEMO_EMAILS } from '../domain/demo';
import { SlotState } from '../domain/slot-state.port';
import { productionWh } from '../domain/solar-curve';
import type { SystemWriterPort as SystemWriter } from './simulator.port';
export class RunSlot {
    constructor(private readonly state: SlotState, private readonly users: UserDirectory, private readonly assets: AssetReader, private readonly writer: SystemWriter, private readonly clock: Clock) {
    }
    async execute(seconds: number, minutes: number, onFailure: (name: string, error: unknown) => void = () => undefined) {
        const slotsPerDay = Math.round(minutes * 60 / seconds);
        const previous = await this.state.load();
        const fresh = BigInt(Math.ceil(this.clock.now().getTime() / 900000 / slotsPerDay) * slotsPerDay + Math.round(slotsPerDay * 7 / 24));
        const slot = previous ? BigInt(previous) + 1n : fresh;
        await this.state.save(String(slot));
        const hour = (Number(slot) % slotsPerDay) / slotsPerDay * 24, slotHours = 24 / slotsPerDay;
        const users = new Set(await this.users.demoIds(DEMO_EMAILS));
        for (const panel of await this.assets.panels({
            approved: true
        })) {
            if (!users.has(panel.userId))
                continue;
            const wh = productionWh(panel.capacityKwp, hour, slotHours, 0.8 + Math.random() * 0.2);
            if (wh > 0)
                try {
                    await this.writer.send('METER', 'recordProduction', [BigInt(panel.chainId), slot, BigInt(wh)]);
                }
                catch (error) {
                    onFailure('recordProduction', error);
                }
        }
        for (const connection of await this.assets.connections({
            approved: true
        })) {
            if (!users.has(connection.userId))
                continue;
            const wh = consumptionWh(connection.kind, hour, slotHours);
            try {
                await this.writer.send('METER', 'recordConsumption', [BigInt(connection.chainId), slot, BigInt(wh)]);
            }
            catch (error) {
                onFailure('recordConsumption', error);
            }
        }
        return {
            slot: String(slot), hour
        };
    }
}
