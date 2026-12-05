import { OnboardingModule } from './modules/onboarding/onboarding.module';
import { ClockModule } from './modules/clock/clock.module';
import { Module } from '@nestjs/common';
import 'reflect-metadata';
import { AccountModule } from './modules/account/account.module';
import { AssetModule } from './modules/asset/asset.module';
import { AutomationModule } from './modules/automation/automation.module';
import { CertificateModule } from './modules/certificate/certificate.module';
import { IdentityModule } from './modules/identity/identity.module';
import { IndexerModule } from './modules/indexer/indexer.module';
import { MarketModule } from './modules/market/market.module';
import { RealtimeModule } from './modules/realtime/realtime.module';
import { SimulatorModule } from './modules/simulator/simulator.module';
import { TradingModule } from './modules/trading/trading.module';
import { WalletModule } from './modules/wallet/wallet.module';
import { ChainModule } from './shared/chain/chain.module';
import { ConfigModule } from './shared/config/config.module';
import { HttpModule } from './shared/http/http.module';
import { DatabaseModule } from './shared/persistence/database.module';
@Module({
    imports: [OnboardingModule, ClockModule, ConfigModule, DatabaseModule, ChainModule, HttpModule, IdentityModule, WalletModule, MarketModule, AssetModule, CertificateModule, AccountModule, TradingModule, IndexerModule, RealtimeModule, SimulatorModule, AutomationModule]
})
export class AppModule {
}
