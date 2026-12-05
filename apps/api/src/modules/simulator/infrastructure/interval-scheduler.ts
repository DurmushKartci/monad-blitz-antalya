import { Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ChainGateway } from '../../../shared/chain/chain-gateway.port';
import { contractErrorName } from '../../../shared/chain/contract-errors';
import { enabled } from '../../../shared/config/app-config';
import { RunAutoBuy } from '../../automation/application/run-auto-buy.usecase';
import { Indexer } from '../../indexer/application/indexer.port';
import { RunSlot } from '../application/run-slot.usecase';
import { SystemWriter } from '../application/system-writer';
export class IntervalScheduler implements OnModuleInit, OnModuleDestroy {
    completedSlots = 0;
    private timer?: NodeJS.Timeout;
    private running?: Promise<void>;
    private stopping = false;
    private readonly logger = new Logger('Simulator');
    constructor(private readonly slot: RunSlot, private readonly automation: RunAutoBuy, private readonly writer: SystemWriter, private readonly chain: ChainGateway, private readonly indexer: Indexer) {
    }
    onModuleInit() {
        if (enabled('SIMULATOR_ENABLED') || enabled('AUTOMATION_ENABLED'))
            this.timer = setInterval(() => {
                if (!this.running && !this.stopping)
                    this.running = this.tick().catch(() => this.logger.warn('Demo dilimi tamamlanamadı.')).finally(() => {
                        this.running = undefined;
                    });
            }, Number(process.env.SLOT_SECONDS || 10) * 1000);
    }
    async tick() {
        await this.indexer.syncTo(await this.chain.getBlockNumber());
        const failure = (name: string, error: unknown) => this.logger.warn(`${name} reddedildi (${contractErrorName(error) || 'CHAIN_REJECTED'}).`);
        if (enabled('SIMULATOR_ENABLED')) {
            const slot = await this.slot.execute(Number(process.env.SLOT_SECONDS || 10), Number(process.env.DEMO_DAY_MINUTES || 16), failure);
            this.logger.log(`Dilim ${slot.slot} (demo saat ${slot.hour.toFixed(1)}) işlendi.`);
        }
        if (enabled('AUTOMATION_ENABLED'))
            await this.automation.execute(failure);
        this.completedSlots++;
        this.logger.log(`Toplam ${this.writer.sent} sistem işlemi, gaz ${Number(this.writer.gasWei) / 1e18} MON.`);
    }
    async onModuleDestroy() {
        this.stopping = true;
        if (this.timer)
            clearInterval(this.timer);
        await this.running;
    }
}
