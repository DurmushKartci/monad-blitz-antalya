import { Global, Logger, Module } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { parseEther } from 'viem';
import { EVENT_BUS, EventBus } from '../../modules/realtime/application/event-bus.port';
import { DEMO_CONTROL, DemoControl } from '../kernel/demo-control';
import { SPEND_LEDGER, SpendLedger } from '../kernel/spend-ledger.port';
import { CHAIN_GATEWAY } from './chain-gateway.port';
import { ViemChainGateway } from './viem-chain.gateway';
import { SpendGuard } from './spend-guard';
import { TypeOrmSpendLedger } from './typeorm-spend-ledger';
@Global()
@Module({ providers: [
    { provide: SPEND_LEDGER, useFactory: (db: DataSource) => new TypeOrmSpendLedger(db), inject: [DataSource] },
    { provide: CHAIN_GATEWAY, useFactory: (ledger: SpendLedger, demo: DemoControl, bus: EventBus) => {
        const hourly = parseEther(process.env.MON_SPEND_LIMIT_PER_HOUR || '3');
        const limit = process.env.MON_SPEND_LIMIT ? parseEther(process.env.MON_SPEND_LIMIT) : hourly;
        const spending = new SpendGuard(limit < hourly ? limit : hourly, ledger, () => {
            demo.stop(); new Logger('SpendGuard').warn('SPEND_LIMIT: demo durduruldu.');
            bus.publish({ id: `spend:${Date.now()}`, type: 'demoStopped', at: new Date().toISOString(), marketId: '', data: { reason: 'SPEND_LIMIT' } });
        });
        return new ViemChainGateway(spending, demo);
    }, inject: [SPEND_LEDGER, DEMO_CONTROL, EVENT_BUS] }
], exports: [CHAIN_GATEWAY, SPEND_LEDGER] })
export class ChainModule {}
