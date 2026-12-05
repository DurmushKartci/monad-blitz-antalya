import { Global, Logger, Module } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { CHAIN_GATEWAY } from '../../shared/chain/chain-gateway.port';
import { CLOCK } from '../../shared/kernel/clock';
import { ASSET_READER } from '../asset/application/asset.port';
import { RunAutoBuy } from '../automation/application/run-auto-buy.usecase';
import { DEMO_CLOCK, DEMO_START_CLEANUP } from '../clock/application/clock.port';
import { USER_DIRECTORY } from '../identity/application/user-directory.port';
import { INDEXER } from '../../shared/kernel/indexer.port';
import { MARKET_READER } from '../../shared/kernel/market.port';
import { EVENT_BUS } from '../realtime/application/event-bus.port';
import { DEMO_RUNNER, PENDING_READINGS } from './application/pending.port';
import { RunDemo } from './application/run-demo.usecase';
import { RunSlot } from './application/run-slot.usecase';
import { SYSTEM_WRITER } from './application/simulator.port';
import { SystemWriter } from './application/system-writer';
import { SLOT_STATE } from './domain/slot-state.port';
import { IntervalScheduler } from './infrastructure/interval-scheduler';
import { TypeOrmPendingReadings } from './infrastructure/typeorm-pending-readings';
import { TypeOrmSlotState } from './infrastructure/typeorm-slot-state';
@Global()
@Module({ providers: [
    { provide: SLOT_STATE, useFactory: (db: DataSource) => new TypeOrmSlotState(db), inject: [DataSource] },
    { provide: PENDING_READINGS, useFactory: (db: DataSource) => new TypeOrmPendingReadings(db, Number(process.env.PENDING_MAX_WINDOWS || 2)), inject: [DataSource] },
    { provide: DEMO_START_CLEANUP, useFactory: (pending: TypeOrmPendingReadings) =>
        () => pending.expireBefore(Math.floor(Date.now() / 1000 / Number(process.env.SETTLE_SECONDS || 30))), inject: [PENDING_READINGS] },
    { provide: SystemWriter, useFactory: (chain: ConstructorParameters<typeof SystemWriter>[0], indexer: ConstructorParameters<typeof SystemWriter>[1]) => new SystemWriter(chain, indexer), inject: [CHAIN_GATEWAY, INDEXER] },
    { provide: SYSTEM_WRITER, useExisting: SystemWriter },
    { provide: RunSlot, useFactory: (state: ConstructorParameters<typeof RunSlot>[0], users: ConstructorParameters<typeof RunSlot>[1], assets: ConstructorParameters<typeof RunSlot>[2], writer: ConstructorParameters<typeof RunSlot>[3], clock: ConstructorParameters<typeof RunSlot>[4]) => new RunSlot(state, users, assets, writer, clock), inject: [SLOT_STATE, USER_DIRECTORY, ASSET_READER, SYSTEM_WRITER, CLOCK] },
    { provide: DEMO_RUNNER, useFactory: (clock: ConstructorParameters<typeof RunDemo>[0], pending: ConstructorParameters<typeof RunDemo>[1], assets: ConstructorParameters<typeof RunDemo>[2], markets: ConstructorParameters<typeof RunDemo>[3], writer: ConstructorParameters<typeof RunDemo>[4], automation: ConstructorParameters<typeof RunDemo>[5], bus: ConstructorParameters<typeof RunDemo>[6]) => new RunDemo(clock, pending, assets, markets, writer, automation, bus, Number(process.env.SETTLE_SECONDS || 30), () => Date.now(), (name, error) => new Logger('Settlement').warn(`${name} reddedildi (${error instanceof Error && 'code' in error ? String(error.code) : 'CHAIN_REJECTED'}); kayıt bekliyor.`)), inject: [DEMO_CLOCK, PENDING_READINGS, ASSET_READER, MARKET_READER, SYSTEM_WRITER, RunAutoBuy, EVENT_BUS] },
    { provide: IntervalScheduler, useFactory: (runner: ConstructorParameters<typeof IntervalScheduler>[0]) => new IntervalScheduler(runner), inject: [DEMO_RUNNER] }
], exports: [DEMO_START_CLEANUP, SYSTEM_WRITER, SystemWriter, RunSlot, PENDING_READINGS] })
export class SimulatorModule {}
