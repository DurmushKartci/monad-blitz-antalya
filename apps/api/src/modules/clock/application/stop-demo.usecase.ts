import { ClockPort } from './clock.port';
export class StopDemo { constructor(private readonly clock: ClockPort) {} execute() { this.clock.stop(); return this.clock.snapshot(); } }
