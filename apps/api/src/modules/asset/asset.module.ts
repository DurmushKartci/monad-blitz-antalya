import { Global, Module } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { MARKET_READER } from '../market/application/market.port';
import { USER_SIGNER } from '../wallet/application/wallet.port';
import { AssetReader } from './application/asset-reader.ts';
import { ASSET_READER, BUY_RULE_SETTER, SELL_RULE_SETTER } from './application/asset.port';
import { RegisterConnection } from './application/register-connection.usecase.ts';
import { RegisterPanel } from './application/register-panel.usecase.ts';
import { SetBuyRule } from './application/set-buy-rule.usecase.ts';
import { SetSellRule } from './application/set-sell-rule.usecase.ts';
import { ASSET_REPOSITORY } from './domain/asset.repository.port.ts';
import { TypeOrmAssetRepository } from './infrastructure/typeorm-asset.repository.ts';
import { ConnectionsController } from './presentation/connections.controller.ts';
import { PanelsController } from './presentation/panels.controller.ts';
@Global()
@Module({
    providers: [
        {
            provide: ASSET_REPOSITORY, useFactory: (p0: ConstructorParameters<typeof TypeOrmAssetRepository>[0]) => new TypeOrmAssetRepository(p0), inject: [DataSource]
        },
        {
            provide: AssetReader, useFactory: (p0: ConstructorParameters<typeof AssetReader>[0]) => new AssetReader(p0), inject: [ASSET_REPOSITORY]
        },
        {
            provide: SetSellRule, useFactory: (p0: ConstructorParameters<typeof SetSellRule>[0], p1: ConstructorParameters<typeof SetSellRule>[1]) => new SetSellRule(p0, p1), inject: [ASSET_READER, USER_SIGNER]
        },
        {
            provide: SetBuyRule, useFactory: (p0: ConstructorParameters<typeof SetBuyRule>[0], p1: ConstructorParameters<typeof SetBuyRule>[1]) => new SetBuyRule(p0, p1), inject: [ASSET_READER, USER_SIGNER]
        },
        {
            provide: RegisterPanel, useFactory: (p0: ConstructorParameters<typeof RegisterPanel>[0], p1: ConstructorParameters<typeof RegisterPanel>[1], p2: ConstructorParameters<typeof RegisterPanel>[2], p3: ConstructorParameters<typeof RegisterPanel>[3]) => new RegisterPanel(p0, p1, p2, p3), inject: [MARKET_READER, USER_SIGNER, ASSET_REPOSITORY, SELL_RULE_SETTER]
        },
        {
            provide: RegisterConnection, useFactory: (p0: ConstructorParameters<typeof RegisterConnection>[0], p1: ConstructorParameters<typeof RegisterConnection>[1], p2: ConstructorParameters<typeof RegisterConnection>[2], p3: ConstructorParameters<typeof RegisterConnection>[3]) => new RegisterConnection(p0, p1, p2, p3), inject: [MARKET_READER, USER_SIGNER, ASSET_REPOSITORY, BUY_RULE_SETTER]
        }, {
            provide: ASSET_READER, useExisting: AssetReader
        }, {
            provide: SELL_RULE_SETTER, useExisting: SetSellRule
        }, {
            provide: BUY_RULE_SETTER, useExisting: SetBuyRule
        }
    ],
    controllers: [PanelsController, ConnectionsController], exports: [AssetReader, SetSellRule, SetBuyRule, RegisterPanel, RegisterConnection, ASSET_READER, SELL_RULE_SETTER, BUY_RULE_SETTER]
})
export class AssetModule {
}
