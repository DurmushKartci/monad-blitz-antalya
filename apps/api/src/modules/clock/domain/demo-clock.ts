import type { ClockResponse } from '../../../../../../packages/shared/src/api';
/** One process-wide clock. Pausing freezes elapsed demo time; resuming preserves it. */
export class DemoClock {
    private elapsedMs = 0;
    private startedAt?: number;
    readonly epoch: number;
    constructor(readonly secondsPerSlot = 1, readonly settleSeconds = 30, private readonly now = () => Date.now()) {
        if (![secondsPerSlot, settleSeconds].every(n => Number.isFinite(n) && n > 0)) throw new Error('Saat hızları pozitif olmalı.');
        const date = new Date(now()); date.setUTCHours(7, 0, 0, 0); this.epoch = date.getTime();
    }
    get running() { return this.startedAt !== undefined; }
    start() { if (!this.running) this.startedAt = this.now(); }
    stop() { if (this.startedAt !== undefined) { this.elapsedMs += this.now() - this.startedAt; this.startedAt = undefined; } }
    snapshot(): ClockResponse {
        const elapsed = this.elapsedMs + (this.startedAt === undefined ? 0 : this.now() - this.startedAt);
        const slot = Math.floor(elapsed / (this.secondsPerSlot * 1000));
        const demoTime = new Date(this.epoch + slot * 900000).toISOString();
        return { demoTime, slot, dayIndex: Math.floor((28 + slot) / 96), secondsPerSlot: this.secondsPerSlot,
            running: this.running, nextSettlementInSec: this.running ? this.settleSeconds - (this.now() / 1000 % this.settleSeconds) : 0 };
    }
}
