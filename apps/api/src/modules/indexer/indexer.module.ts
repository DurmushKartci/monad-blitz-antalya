import { DEMO_CLOCK, ClockPort } from '../clock/application/clock.port';
import { Global, Module } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { CHAIN_GATEWAY } from '../../shared/chain/chain-gateway.port.ts';
import { EVENT_BUS } from '../realtime/application/event-bus.port.ts';
import { POOL_SHARE_READER } from '../trading/application/trading.port';
import { INDEXER } from '../../shared/kernel/indexer.port';
import { ProjectChainEvents } from './application/project-chain-events.usecase.ts';
import { PROJECTION_STORE } from './domain/projection-store.port.ts';
import { ChainLogPoller } from './infrastructure/chain-log-poller.ts';
import { TypeOrmProjectionStore } from './infrastructure/typeorm-projection-store.ts';
@Global()
@Module({
    providers: [
        {
            provide: PROJECTION_STORE, useFactory: (p0: ConstructorParameters<typeof TypeOrmProjectionStore>[0]) => new TypeOrmProjectionStore(p0), inject: [DataSource]
        },
        {
            provide: ProjectChainEvents, useFactory: (p0: ConstructorParameters<typeof ProjectChainEvents>[0], p1: ConstructorParameters<typeof ProjectChainEvents>[1], p2: ConstructorParameters<typeof ProjectChainEvents>[2], p3: ConstructorParameters<typeof ProjectChainEvents>[3], demo: ClockPort) => new ProjectChainEvents(p0, p1, p2, p3, demo), inject: [PROJECTION_STORE, CHAIN_GATEWAY, EVENT_BUS, POOL_SHARE_READER, DEMO_CLOCK]
        },
        {
            provide: ChainLogPoller, useFactory: (p0: ConstructorParameters<typeof ChainLogPoller>[0], p1: ConstructorParameters<typeof ChainLogPoller>[1]) => new ChainLogPoller(p0, p1), inject: [CHAIN_GATEWAY, ProjectChainEvents]
        },
        {
            provide: INDEXER, useExisting: ProjectChainEvents
        }
    ],
    controllers: [], exports: [ProjectChainEvents, INDEXER]
})
export class IndexerModule {
}
