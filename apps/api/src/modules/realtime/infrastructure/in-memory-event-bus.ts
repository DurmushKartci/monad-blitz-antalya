import { Subject } from 'rxjs';
import type { ServerEvent } from '../../../../../../packages/shared/src/events';
import { EventBus } from '../application/event-bus.port';
export class InMemoryEventBus implements EventBus {
    private readonly subject = new Subject<ServerEvent>();
    publish(event: ServerEvent) {
        this.subject.next(event);
    }
    subscribe(listener: (event: ServerEvent) => void) {
        const sub = this.subject.subscribe(listener);
        return () => sub.unsubscribe();
    }
    close() {
        this.subject.complete();
    }
    onModuleDestroy() {
        this.close();
    }
}
