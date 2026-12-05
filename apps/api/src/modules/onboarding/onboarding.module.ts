import { RegisterController } from './presentation/register.controller';
import { Global, Module } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { CLOCK } from '../../shared/kernel/clock';
import { ASSET_READER } from '../asset/application/asset.port';
import { RegisterPanel } from '../asset/application/register-panel.usecase';
import { RegisterConnection } from '../asset/application/register-connection.usecase';
import { RegisterUser } from '../identity/application/register-user.usecase';
import { MARKET_READER } from '../../shared/kernel/market.port';
import { BUDGET_DEPOSITOR } from '../trading/application/trading.port';
import { RegisterDemoUser } from './application/register-demo-user.usecase';
import { DEMO_HISTORY } from './domain/history.port';
import { TypeOrmHistoryStore } from './infrastructure/typeorm-history.store';
@Global()
@Module({ providers: [
    { provide: DEMO_HISTORY, useFactory: (db: DataSource) => new TypeOrmHistoryStore(db), inject: [DataSource] },
    { provide: RegisterDemoUser, useFactory: (...args: ConstructorParameters<typeof RegisterDemoUser>) => new RegisterDemoUser(...args),
        inject: [RegisterUser, MARKET_READER, RegisterPanel, RegisterConnection, BUDGET_DEPOSITOR, ASSET_READER, DEMO_HISTORY, CLOCK] }
], controllers: [RegisterController], exports: [RegisterDemoUser] })
export class OnboardingModule {}
