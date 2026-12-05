import { PENDING_READINGS } from '../simulator/application/pending.port';
import { Global, Module } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { ASSET_READER } from '../asset/application/asset.port';
import { MARKET_READER } from '../market/application/market.port';
import { BALANCE_READER, POOL_SHARE_READER } from '../trading/application/trading.port';
import { GetUserAccount } from './application/get-user-account.usecase.ts';
import { ACCOUNT_REPOSITORY } from './domain/account.repository.port.ts';
import { TypeOrmAccountRepository } from './infrastructure/typeorm-account.repository.ts';
import { UsersController } from './presentation/users.controller.ts';
@Global()
@Module({
    providers: [
        {
            provide: ACCOUNT_REPOSITORY, useFactory: (p0: ConstructorParameters<typeof TypeOrmAccountRepository>[0]) => new TypeOrmAccountRepository(p0), inject: [DataSource]
        },
        {
            provide: GetUserAccount, useFactory: (p0: ConstructorParameters<typeof GetUserAccount>[0], p1: ConstructorParameters<typeof GetUserAccount>[1], p2: ConstructorParameters<typeof GetUserAccount>[2], p3: ConstructorParameters<typeof GetUserAccount>[3], p4: ConstructorParameters<typeof GetUserAccount>[4], p5: ConstructorParameters<typeof GetUserAccount>[5]) => new GetUserAccount(p0, p1, p2, p3, p4, p5), inject: [ACCOUNT_REPOSITORY, ASSET_READER, MARKET_READER, BALANCE_READER, POOL_SHARE_READER, PENDING_READINGS]
        }
    ],
    controllers: [UsersController], exports: [GetUserAccount]
})
export class AccountModule {
}
