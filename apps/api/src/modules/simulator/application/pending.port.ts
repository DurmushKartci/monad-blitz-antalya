export { PENDING_READINGS } from '../domain/pending-readings.port';
export type { PendingReadings, PendingReading } from '../domain/pending-readings.port';
export const DEMO_RUNNER = Symbol('DemoRunner');
export interface DemoRunner { tick(): Promise<void>; settle(): Promise<void>; }
