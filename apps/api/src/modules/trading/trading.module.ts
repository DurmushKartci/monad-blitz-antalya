import { Global, Module } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { CHAIN_GATEWAY } from '../../shared/chain/chain-gateway.port.ts';
import { ASSET_READER } from '../asset/application/asset.port';
import { CERTIFICATE_READER } from '../certificate/application/certificate.port';
import { MARKET_READER } from '../market/application/market.port';
import { USER_SIGNER } from '../wallet/application/wallet.port';
import { BuyEnergy } from './application/buy-energy.usecase.ts';
import { ClaimIncome } from './application/claim-income.usecase.ts';
import { DepositBudget } from './application/deposit-budget.usecase.ts';
import { GetBalance } from './application/get-balance.usecase.ts';
import { GetPoolShare } from './application/get-pool-share.usecase.ts';
import { RetireEnergy } from './application/retire-energy.usecase.ts';
import { SellFromWallet } from './application/sell-from-wallet.usecase.ts';
import { TradeReader } from './application/trade-reader.ts';
import { BALANCE_READER, BUDGET_DEPOSITOR, POOL_SHARE_READER, TRADE_READER } from './application/trading.port';
import { WithdrawBudget } from './application/withdraw-budget.usecase.ts';
import { TRADING_REPOSITORY } from './domain/trading.repository.port.ts';
import { TypeOrmTradingRepository } from './infrastructure/typeorm-trading.repository.ts';
import { TradingController } from './presentation/trading.controller.ts';
@Global()
@Module({
    providers: [
        {
            provide: TRADING_REPOSITORY, useFactory: (p0: ConstructorParameters<typeof TypeOrmTradingRepository>[0]) => new TypeOrmTradingRepository(p0), inject: [DataSource]
        },
        {
            provide: TradeReader, useFactory: (p0: ConstructorParameters<typeof TradeReader>[0]) => new TradeReader(p0), inject: [TRADING_REPOSITORY]
        },
        {
            provide: GetBalance, useFactory: (p0: ConstructorParameters<typeof GetBalance>[0]) => new GetBalance(p0), inject: [CHAIN_GATEWAY]
        },
        {
            provide: GetPoolShare, useFactory: (p0: ConstructorParameters<typeof GetPoolShare>[0]) => new GetPoolShare(p0), inject: [CHAIN_GATEWAY]
        },
        {
            provide: BuyEnergy, useFactory: (p0: ConstructorParameters<typeof BuyEnergy>[0], p1: ConstructorParameters<typeof BuyEnergy>[1], p2: ConstructorParameters<typeof BuyEnergy>[2], p3: ConstructorParameters<typeof BuyEnergy>[3], p4: ConstructorParameters<typeof BuyEnergy>[4]) => new BuyEnergy(p0, p1, p2, p3, p4), inject: [MARKET_READER, USER_SIGNER, BALANCE_READER, TRADING_REPOSITORY, CHAIN_GATEWAY]
        },
        {
            provide: SellFromWallet, useFactory: (p0: ConstructorParameters<typeof SellFromWallet>[0], p1: ConstructorParameters<typeof SellFromWallet>[1], p2: ConstructorParameters<typeof SellFromWallet>[2], p3: ConstructorParameters<typeof SellFromWallet>[3]) => new SellFromWallet(p0, p1, p2, p3), inject: [MARKET_READER, USER_SIGNER, BALANCE_READER, POOL_SHARE_READER]
        },
        {
            provide: ClaimIncome, useFactory: (p0: ConstructorParameters<typeof ClaimIncome>[0], p1: ConstructorParameters<typeof ClaimIncome>[1], p2: ConstructorParameters<typeof ClaimIncome>[2]) => new ClaimIncome(p0, p1, p2), inject: [MARKET_READER, USER_SIGNER, POOL_SHARE_READER]
        },
        {
            provide: DepositBudget, useFactory: (p0: ConstructorParameters<typeof DepositBudget>[0], p1: ConstructorParameters<typeof DepositBudget>[1]) => new DepositBudget(p0, p1), inject: [ASSET_READER, USER_SIGNER]
        },
        {
            provide: RetireEnergy, useFactory: (p0: ConstructorParameters<typeof RetireEnergy>[0], p1: ConstructorParameters<typeof RetireEnergy>[1], p2: ConstructorParameters<typeof RetireEnergy>[2], p3: ConstructorParameters<typeof RetireEnergy>[3], p4: ConstructorParameters<typeof RetireEnergy>[4]) => new RetireEnergy(p0, p1, p2, p3, p4), inject: [MARKET_READER, ASSET_READER, USER_SIGNER, BALANCE_READER, CERTIFICATE_READER]
        },
        {
            provide: WithdrawBudget, useFactory: (p0: ConstructorParameters<typeof WithdrawBudget>[0]) => new WithdrawBudget(p0), inject: [BUDGET_DEPOSITOR]
        }, {
            provide: BALANCE_READER, useExisting: GetBalance
        }, {
            provide: POOL_SHARE_READER, useExisting: GetPoolShare
        }, {
            provide: TRADE_READER, useExisting: TradeReader
        }, {
            provide: BUDGET_DEPOSITOR, useExisting: DepositBudget
        }
    ],
    controllers: [TradingController], exports: [TradeReader, GetBalance, GetPoolShare, BuyEnergy, SellFromWallet, ClaimIncome, DepositBudget, RetireEnergy, WithdrawBudget, BALANCE_READER, POOL_SHARE_READER, TRADE_READER, BUDGET_DEPOSITOR]
})
export class TradingModule {
}
