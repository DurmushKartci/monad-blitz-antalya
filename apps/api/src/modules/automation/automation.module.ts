import { Global, Module } from '@nestjs/common';
import { CHAIN_GATEWAY } from '../../shared/chain/chain-gateway.port.ts';
import { CLOCK } from '../../shared/kernel/clock.ts';
import { ASSET_READER } from '../asset/application/asset.port';
import { USER_DIRECTORY } from '../identity/application/user-directory.port.ts';
import { MARKET_READER } from '../market/application/market.port';
import { SYSTEM_WRITER } from '../simulator/application/simulator.port';
import { RunAutoBuy } from './application/run-auto-buy.usecase.ts';
@Global()
@Module({
    providers: [
        {
            provide: RunAutoBuy, useFactory: (p0: ConstructorParameters<typeof RunAutoBuy>[0], p1: ConstructorParameters<typeof RunAutoBuy>[1], p2: ConstructorParameters<typeof RunAutoBuy>[2], p3: ConstructorParameters<typeof RunAutoBuy>[3], p4: ConstructorParameters<typeof RunAutoBuy>[4], p5: ConstructorParameters<typeof RunAutoBuy>[5]) => new RunAutoBuy(p0, p1, p2, p3, p4, p5), inject: [CHAIN_GATEWAY, CLOCK, USER_DIRECTORY, ASSET_READER, MARKET_READER, SYSTEM_WRITER]
        }
    ],
    controllers: [], exports: [RunAutoBuy]
})
export class AutomationModule {
}
