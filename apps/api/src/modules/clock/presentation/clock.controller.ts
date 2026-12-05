import { Controller, Get, Inject, Post, UseGuards } from '@nestjs/common';
import { SPEND_LEDGER, SpendLedger } from '../../../shared/kernel/spend-ledger.port';
import { GetClock } from '../application/get-clock.usecase';
import { StartDemo } from '../application/start-demo.usecase';
import { StopDemo } from '../application/stop-demo.usecase';
import { AdminTokenGuard } from './admin-token.guard';
@Controller()
export class ClockController {
    constructor(private readonly getClock: GetClock, private readonly start: StartDemo, private readonly stop: StopDemo,
        @Inject(SPEND_LEDGER) private readonly ledger: SpendLedger) {}
    @Get('clock') get() { return this.getClock.execute(); }
    @Post('admin/demo/start') @UseGuards(AdminTokenGuard) startDemo() { return this.start.execute(); }
    @Post('admin/demo/stop') @UseGuards(AdminTokenGuard) stopDemo() { return this.stop.execute(); }
    @Get('admin/spend') @UseGuards(AdminTokenGuard) spend() { return this.ledger.summary(); }
}
