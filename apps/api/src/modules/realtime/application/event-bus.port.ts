import type { ServerEvent } from '../../../../../../packages/shared/src/events';
export const EVENT_BUS = Symbol('EventBus');
export interface EventBus {
    publish(event: ServerEvent): void;
    subscribe(listener: (event: ServerEvent) => void): () => void;
    close(): void;
}
