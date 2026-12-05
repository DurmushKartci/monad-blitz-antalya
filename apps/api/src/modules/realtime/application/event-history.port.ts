import type { ServerEvent } from '../../../../../../packages/shared/src/events';
export const EVENT_HISTORY = Symbol('EventHistory');
export interface EventHistory {
    after(block: string, index: string, marketId?: string): Promise<ServerEvent[]>;
}
