import type { ProjectionTables } from '../../../shared/kernel/projections';
type Reading = ProjectionTables['Reading']; type Trade = ProjectionTables['Trade']; type Certificate = ProjectionTables['Certificate'];
export interface DemoHistory { readings: (Reading & { shortfallWh: number; handled: boolean })[]; trades: (Trade & { connectionId: string })[]; certificates: Certificate[]; }
export const DEMO_HISTORY = Symbol('DemoHistory');
export interface HistoryStore { save(userId: string, history: DemoHistory): Promise<void>; }
