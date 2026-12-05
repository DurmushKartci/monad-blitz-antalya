import { Controller, Headers, Query, Sse } from '@nestjs/common';
import { StreamEvents } from '../application/stream-events.usecase.ts';
@Controller()
export class EventsController {
    constructor(private readonly streamEvents: StreamEvents) {
    }
    @Sse('events')
    get(
    @Query('marketId')
    marketId?: string,
    @Headers('last-event-id')
    header?: string,
    @Query('lastEventId')
    query?: string) {
        return this.streamEvents.execute(marketId, header || query);
    }
}
