import { Controller, Get, Param, Query } from '@nestjs/common';
import { GetMarket } from '../application/get-market.usecase.ts';
import { GetPriceHistory } from '../application/get-price-history.usecase.ts';
import { ListMarkets } from '../application/list-markets.usecase.ts';
@Controller()
export class MarketsController {
    constructor(private readonly listMarkets: ListMarkets, private readonly getMarket: GetMarket, private readonly getPriceHistory: GetPriceHistory) {
    }
    @Get('markets')
    list() {
        return this.listMarkets.execute();
    }
    @Get('markets/:id')
    get(
    @Param('id')
    id: string) {
        return this.getMarket.execute(id);
    }
    @Get('markets/:id/price-history')
    history(
    @Param('id')
    id: string,
    @Query('range')
    range?: string) {
        return this.getPriceHistory.execute(id, range);
    }
}
