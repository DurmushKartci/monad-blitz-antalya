import { Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ChainGateway } from '../../../shared/chain/chain-gateway.port';
import { enabled } from '../../../shared/config/app-config';
import { ProjectChainEvents } from '../application/project-chain-events.usecase';
export class ChainLogPoller implements OnModuleInit, OnModuleDestroy {
    private timer?: NodeJS.Timeout;
    private running?: Promise<void>;
    private readonly logger = new Logger('Indexer');
    constructor(private readonly chain: ChainGateway, private readonly indexer: ProjectChainEvents) {
    }
    onModuleInit() {
        if (enabled('INDEXER_ENABLED')) {
            void this.tick();
            this.timer = setInterval(() => void this.tick(), 1000);
        }
    }
    async tick() {
        if (this.running)
            return;
        this.running = this.chain.getBlockNumber().then(block => this.indexer.syncTo(block)).catch(() => {
            this.logger.warn('İndeksleme tamamlanamadı; kayıtlı bloktan tekrar denenecek.');
        }).finally(() => {
            this.running = undefined;
        });
        await this.running;
    }
    async onModuleDestroy() {
        if (this.timer)
            clearInterval(this.timer);
        await this.running;
        await this.indexer.stop();
    }
}
