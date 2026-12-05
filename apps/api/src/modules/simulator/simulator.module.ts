import { Global, Module } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { CHAIN_GATEWAY } from '../../shared/chain/chain-gateway.port.ts';
import { CLOCK } from '../../shared/kernel/clock.ts';
import { ASSET_READER } from '../asset/application/asset.port';
import { RunAutoBuy } from '../automation/application/run-auto-buy.usecase.ts';
import { USER_DIRECTORY } from '../identity/application/user-directory.port.ts';
import { INDEXER } from '../indexer/application/indexer.port.ts';
import { RunSlot } from './application/run-slot.usecase.ts';
import { SYSTEM_WRITER } from './application/simulator.port';
import { SystemWriter } from './application/system-writer.ts';
import { SLOT_STATE } from './domain/slot-state.port.ts';
import { IntervalScheduler } from './infrastructure/interval-scheduler.ts';
import { TypeOrmSlotState } from './infrastructure/typeorm-slot-state.ts';
@Global()
@Module({
    providers: [
        {
            provide: SLOT_STATE, useFactory: (p0: ConstructorParameters<typeof TypeOrmSlotState>[0]) => new TypeOrmSlotState(p0), inject: [DataSource]
        },
        {
            provide: SystemWriter, useFactory: (p0: ConstructorParameters<typeof SystemWriter>[0], p1: ConstructorParameters<typeof SystemWriter>[1]) => new SystemWriter(p0, p1), inject: [CHAIN_GATEWAY, INDEXER]
        },
        {
            provide: RunSlot, useFactory: (p0: ConstructorParameters<typeof RunSlot>[0], p1: ConstructorParameters<typeof RunSlot>[1], p2: ConstructorParameters<typeof RunSlot>[2], p3: ConstructorParameters<typeof RunSlot>[3], p4: ConstructorParameters<typeof RunSlot>[4]) => new RunSlot(p0, p1, p2, p3, p4), inject: [SLOT_STATE, USER_DIRECTORY, ASSET_READER, SYSTEM_WRITER, CLOCK]
        },
        {
            provide: IntervalScheduler, useFactory: (p0: ConstructorParameters<typeof IntervalScheduler>[0], p1: ConstructorParameters<typeof IntervalScheduler>[1], p2: ConstructorParameters<typeof IntervalScheduler>[2], p3: ConstructorParameters<typeof IntervalScheduler>[3], p4: ConstructorParameters<typeof IntervalScheduler>[4]) => new IntervalScheduler(p0, p1, p2, p3, p4), inject: [RunSlot, RunAutoBuy, SYSTEM_WRITER, CHAIN_GATEWAY, INDEXER]
        }, {
            provide: SYSTEM_WRITER, useExisting: SystemWriter
        }
    ],
    controllers: [], exports: [SystemWriter, RunSlot, SYSTEM_WRITER]
})
export class SimulatorModule {
}
