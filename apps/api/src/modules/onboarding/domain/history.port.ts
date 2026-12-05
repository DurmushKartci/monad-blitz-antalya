import type { Certificate, Reading, Trade } from '../../../../../../packages/shared/src/types';
export interface DemoHistory { readings: (Reading & { shortfallWh: number; handled: boolean })[]; trades: (Trade & { connectionId: string })[]; certificates: Certificate[]; }
export const DEMO_HISTORY = Symbol('DemoHistory');
export interface HistoryStore { save(userId: string, history: DemoHistory): Promise<void>; }
