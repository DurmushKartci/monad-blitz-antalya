import { Body, Controller, Post, UseGuards } from '@nestjs/common';
import { CurrentUser } from '../../../shared/http/current-user.decorator';
import { BuyDto, FundsDto, MarketIdDto, RetireDto, SellDto } from '../../../shared/http/dto';
import { JwtGuard } from '../../../shared/http/jwt.guard';
import type { User } from '../../identity/application/user-view';
import { BuyEnergy } from '../application/buy-energy.usecase.ts';
import { ClaimIncome } from '../application/claim-income.usecase.ts';
import { DepositBudget } from '../application/deposit-budget.usecase.ts';
import { RetireEnergy } from '../application/retire-energy.usecase.ts';
import { SellFromWallet } from '../application/sell-from-wallet.usecase.ts';
import { WithdrawBudget } from '../application/withdraw-budget.usecase.ts';
@Controller()
export class TradingController {
    constructor(private readonly buyEnergy: BuyEnergy, private readonly sellFromWallet: SellFromWallet, private readonly claimIncome: ClaimIncome, private readonly depositBudget: DepositBudget, private readonly withdrawBudget: WithdrawBudget, private readonly retireEnergy: RetireEnergy) {
    }
    @Post('buy')
    @UseGuards(JwtGuard)
    buy(
    @CurrentUser()
    user: User,
    @Body()
    body: BuyDto) {
        return this.buyEnergy.execute(user, body);
    }
    @Post('sell')
    @UseGuards(JwtGuard)
    sell(
    @CurrentUser()
    user: User,
    @Body()
    body: SellDto) {
        return this.sellFromWallet.execute(user, body);
    }
    @Post('claim')
    @UseGuards(JwtGuard)
    claim(
    @CurrentUser()
    user: User,
    @Body()
    body: MarketIdDto) {
        return this.claimIncome.execute(user, body);
    }
    @Post('deposit')
    @UseGuards(JwtGuard)
    deposit(
    @CurrentUser()
    user: User,
    @Body()
    body: FundsDto) {
        return this.depositBudget.execute(user, body);
    }
    @Post('withdraw')
    @UseGuards(JwtGuard)
    withdraw(
    @CurrentUser()
    user: User,
    @Body()
    body: FundsDto) {
        return this.withdrawBudget.execute(user, body);
    }
    @Post('retire')
    @UseGuards(JwtGuard)
    retire(
    @CurrentUser()
    user: User,
    @Body()
    body: RetireDto) {
        return this.retireEnergy.execute(user, body);
    }
}
