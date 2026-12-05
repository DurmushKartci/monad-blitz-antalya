import { Global, Module } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { EVENT_BUS } from './application/event-bus.port.ts';
import { EVENT_HISTORY } from './application/event-history.port.ts';
import { StreamEvents } from './application/stream-events.usecase.ts';
import { InMemoryEventBus } from './infrastructure/in-memory-event-bus.ts';
import { TypeOrmEventHistory } from './infrastructure/typeorm-event-history.ts';
import { EventsController } from './presentation/events.controller.ts';
@Global()
@Module({
    providers: [
        {
            provide: EVENT_BUS, useFactory: () => new InMemoryEventBus(), inject: []
        },
        {
            provide: EVENT_HISTORY, useFactory: (p0: ConstructorParameters<typeof TypeOrmEventHistory>[0]) => new TypeOrmEventHistory(p0), inject: [DataSource]
        },
        {
            provide: StreamEvents, useFactory: (p0: ConstructorParameters<typeof StreamEvents>[0], p1: ConstructorParameters<typeof StreamEvents>[1]) => new StreamEvents(p0, p1), inject: [EVENT_BUS, EVENT_HISTORY]
        }
    ],
    controllers: [EventsController], exports: [StreamEvents, EVENT_BUS]
})
export class RealtimeModule {
}
