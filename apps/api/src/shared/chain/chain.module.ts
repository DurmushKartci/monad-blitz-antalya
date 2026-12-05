import { Global, Module } from '@nestjs/common';
import { CHAIN_GATEWAY } from './chain-gateway.port';
import { ViemChainGateway } from './viem-chain.gateway';
@Global()
@Module({
    providers: [{
            provide: CHAIN_GATEWAY, useClass: ViemChainGateway
        }], exports: [CHAIN_GATEWAY]
})
export class ChainModule {
}
