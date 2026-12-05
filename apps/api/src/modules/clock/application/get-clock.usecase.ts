import { ClockPort } from './clock.port';
export class GetClock { constructor(private readonly clock: ClockPort) {} execute() { return this.clock.snapshot(); } }
