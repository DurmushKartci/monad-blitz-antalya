import type { ClockResponse } from '../../../../../../packages/shared/src/api';
export const DEMO_CLOCK = Symbol('DemoClock');
export interface ClockPort { readonly running: boolean; start(): void; stop(): void; snapshot(): ClockResponse; }

export const DEMO_START_CLEANUP = Symbol('DemoStartCleanup');
