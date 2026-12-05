import { Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { DemoRunner } from '../application/pending.port';
/** Scheduling depends only on an application port; ticks never wait for chain receipts. */
export class IntervalScheduler implements OnModuleInit, OnModuleDestroy {
    completedSlots = 0;
    private timer?: NodeJS.Timeout;
    private ticking?: Promise<void>;
    private settling?: Promise<void>;
    private stopping = false;
    private readonly logger = new Logger('Simulator');
    constructor(private readonly runner: DemoRunner) {}
    onModuleInit() {
        this.timer = setInterval(() => {
            if (this.stopping) return;
            if (!this.ticking) this.ticking = this.runner.tick().then(() => { this.completedSlots++; })
                .catch(() => this.logger.warn('Demo dilimi tamamlanamadı.')).finally(() => { this.ticking = undefined; });
            if (!this.settling) this.settling = this.runner.settle()
                .catch(() => this.logger.warn('Mutabakat tamamlanamadı; bekleyen kayıtlar korunuyor.')).finally(() => { this.settling = undefined; });
        }, Math.max(20, Math.min(Number(process.env.SECONDS_PER_SLOT || 1) * 1000, 1000)));
    }
    async tick() { await this.runner.tick(); await this.runner.settle(); }
    async onModuleDestroy() {
        this.stopping = true;
        if (this.timer) clearInterval(this.timer);
        await Promise.all([this.ticking, this.settling]);
    }
}
