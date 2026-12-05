import { Observable, Subscriber } from 'rxjs';
import type { ServerEvent } from '../../../../../../packages/shared/src/events';
import { EventBus } from './event-bus.port';
import { EventHistory } from './event-history.port';
export interface SseFrame {
    id: string;
    type: string;
    data: ServerEvent;
}
export class StreamEvents {
    constructor(private readonly bus: EventBus, private readonly history: EventHistory) {
    }
    execute(marketId?: string, lastId?: string): Observable<SseFrame> {
        return new Observable((subscriber: Subscriber<SseFrame>) => {
            let replaying = true, closed = false;
            const queued: ServerEvent[] = [], seen = new Set<string>();
            const send = (event: ServerEvent) => {
                if (closed || (marketId && event.marketId !== marketId && event.type !== 'tick' && event.type !== 'demoStopped') || seen.has(event.id))
                    return;
                seen.add(event.id);
                subscriber.next({
                    id: event.id, type: event.type, data: event
                });
            };
            const unsubscribe = this.bus.subscribe(event => replaying ? queued.push(event) : send(event));
            const replay = async () => {
                if (lastId && /^\d+:\d+$/.test(lastId)) {
                    let [block, index] = lastId.split(':');
                    for (;;) {
                        if (closed)
                            return;
                        const rows = await this.history.after(block, index, marketId);
                        rows.forEach(row => send(row));
                        if (rows.length < 500)
                            break;
                        [block, index] = rows[rows.length - 1].id.split(':');
                    }
                }
                replaying = false;
                queued.forEach(send);
            };
            void replay().catch(() => subscriber.error(new Error('Olay akışı okunamadı.')));
            return () => {
                closed = true;
                unsubscribe();
            };
        });
    }
}
