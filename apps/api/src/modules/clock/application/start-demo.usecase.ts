import { ClockPort } from './clock.port';
export class StartDemo {
    constructor(private readonly clock: ClockPort, private readonly cleanup: () => Promise<void>) {}
    async execute() {
        if (!this.clock.running) await this.cleanup();
        this.clock.start();
        return this.clock.snapshot();
    }
}
