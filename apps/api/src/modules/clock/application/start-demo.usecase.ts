import { ClockPort } from './clock.port';
export class StartDemo { constructor(private readonly clock: ClockPort) {} execute() { this.clock.start(); return this.clock.snapshot(); } }
