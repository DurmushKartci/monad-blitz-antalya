import { DEMO_CLOCK, ClockPort } from '../clock/application/clock.port';
import { Global, Module } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { CLOCK } from '../../shared/kernel/clock.ts';
import { ASSET_READER } from '../asset/application/asset.port';
import { TRADE_READER } from '../trading/application/trading.port';
import { GetMarket } from './application/get-market.usecase.ts';
import { GetPriceHistory } from './application/get-price-history.usecase.ts';
import { ListMarkets } from './application/list-markets.usecase.ts';
import { MarketReader } from './application/market-reader.ts';
import { MARKET_READER, PRICE_HISTORY_READER } from '../../shared/kernel/market.port';
import { MARKET_REPOSITORY } from './domain/market.repository.port.ts';
import { TypeOrmMarketRepository } from './infrastructure/typeorm-market.repository.ts';
import { MarketsController } from './presentation/markets.controller.ts';
@Global()
@Module({
    providers: [
        {
            provide: MARKET_REPOSITORY, useFactory: (p0: ConstructorParameters<typeof TypeOrmMarketRepository>[0]) => new TypeOrmMarketRepository(p0), inject: [DataSource]
        },
        {
            provide: MarketReader, useFactory: (p0: ConstructorParameters<typeof MarketReader>[0]) => new MarketReader(p0), inject: [MARKET_REPOSITORY]
        },
        {
            provide: ListMarkets, useFactory: (p0: ConstructorParameters<typeof ListMarkets>[0]) => new ListMarkets(p0), inject: [MARKET_READER]
        },
        {
            provide: GetPriceHistory, useFactory: (p0: ConstructorParameters<typeof GetPriceHistory>[0], p1: ConstructorParameters<typeof GetPriceHistory>[1], p2: ConstructorParameters<typeof GetPriceHistory>[2], demo: ClockPort) => new GetPriceHistory(p0, p1, p2, demo), inject: [MARKET_READER, MARKET_REPOSITORY, CLOCK, DEMO_CLOCK]
        },
        {
            provide: GetMarket, useFactory: (p0: ConstructorParameters<typeof GetMarket>[0], p1: ConstructorParameters<typeof GetMarket>[1], p2: ConstructorParameters<typeof GetMarket>[2], p3: ConstructorParameters<typeof GetMarket>[3]) => new GetMarket(p0, p1, p2, p3), inject: [MARKET_READER, ASSET_READER, PRICE_HISTORY_READER, TRADE_READER]
        }, {
            provide: MARKET_READER, useExisting: MarketReader
        }, {
            provide: PRICE_HISTORY_READER, useExisting: GetPriceHistory
        }
    ],
    controllers: [MarketsController], exports: [MarketReader, ListMarkets, GetPriceHistory, GetMarket, MARKET_READER, PRICE_HISTORY_READER]
})
export class MarketModule {
}
