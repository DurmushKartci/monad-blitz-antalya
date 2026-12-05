import { Global, Module } from '@nestjs/common';
import { DEMO_CONTROL } from '../../shared/kernel/demo-control';
import { DEMO_CLOCK, DEMO_START_CLEANUP } from './application/clock.port';
import { GetClock } from './application/get-clock.usecase';
import { StartDemo } from './application/start-demo.usecase';
import { StopDemo } from './application/stop-demo.usecase';
import { DemoClock } from './domain/demo-clock';
import { ClockController } from './presentation/clock.controller';
import { AdminTokenGuard } from './presentation/admin-token.guard';
@Global()
@Module({ providers: [
    { provide: DEMO_CLOCK, useFactory: () => { const clock = new DemoClock(Number(process.env.SECONDS_PER_SLOT || 1), Number(process.env.SETTLE_SECONDS || 30));
        if (process.env.DEMO_AUTOSTART === 'true') clock.start(); return clock; } },
    { provide: DEMO_CONTROL, useExisting: DEMO_CLOCK },
    { provide: GetClock, useFactory: (clock: DemoClock) => new GetClock(clock), inject: [DEMO_CLOCK] },
    { provide: StartDemo, useFactory: (clock: DemoClock, cleanup: () => Promise<void>) => new StartDemo(clock, cleanup), inject: [DEMO_CLOCK, DEMO_START_CLEANUP] },
    { provide: StopDemo, useFactory: (clock: DemoClock) => new StopDemo(clock), inject: [DEMO_CLOCK] }, AdminTokenGuard
], controllers: [ClockController], exports: [DEMO_CLOCK, DEMO_CONTROL] })
export class ClockModule {}
