import { NestFactory } from '@nestjs/core';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { AppModule } from '../app.module';
import { defaultBuy, defaultSell } from '../modules/asset/application/default-rules';
import { RegisterConnection } from '../modules/asset/application/register-connection.usecase.ts';
import { RegisterPanel } from '../modules/asset/application/register-panel.usecase.ts';
import { SetBuyRule } from '../modules/asset/application/set-buy-rule.usecase.ts';
import { SetSellRule } from '../modules/asset/application/set-sell-rule.usecase.ts';
import { ConnectionEntity } from '../modules/asset/infrastructure/connection.orm-entity.ts';
import { PanelEntity } from '../modules/asset/infrastructure/panel.orm-entity.ts';
import { RegisterUser } from '../modules/identity/application/register-user.usecase.ts';
import { UserEntity } from '../modules/identity/infrastructure/user.orm-entity.ts';
import { Indexer, INDEXER } from '../modules/indexer/application/indexer.port';
import { ListMarkets } from '../modules/market/application/list-markets.usecase.ts';
import { DEMO_USERS } from '../modules/simulator/domain/demo';
import { DepositBudget } from '../modules/trading/application/deposit-budget.usecase.ts';
import { Address, CHAIN_GATEWAY, ChainGateway } from '../shared/chain/chain-gateway.port';
import { ViemChainGateway } from '../shared/chain/viem-chain.gateway';
import { required } from '../shared/config/app-config';
import { DomainError } from '../shared/kernel/errors';
import { amount } from '../shared/kernel/units';
export async function seed() {
    process.env.DEMO_AUTOSTART = 'false';
    process.env.INDEXER_ENABLED = process.env.SIMULATOR_ENABLED = process.env.AUTOMATION_ENABLED = 'false';
    // Never start background senders while seeding.
    process.env.INDEXER_ENABLED = process.env.SIMULATOR_ENABLED = process.env.AUTOMATION_ENABLED = 'false';
    const password = required('SEED_PASSWORD');
    if (password.length < 8 || Buffer.byteLength(password) > 72)
        throw new Error('SEED_PASSWORD 8 karakterden kısa veya 72 bayttan uzun olamaz.');
    const app = await NestFactory.createApplicationContext(AppModule, {
        logger: ['error', 'warn']
    });
    try {
        const db = app.get(DataSource), chain = app.get<ChainGateway>(CHAIN_GATEWAY);
        const auth = {
            register: (input: Parameters<RegisterUser['execute']>[0]) => app.get(RegisterUser).execute(input)
        };
        const api = {
            markets: () => app.get(ListMarkets).execute(), panelRule: (...args: Parameters<SetSellRule['execute']>) => app.get(SetSellRule).execute(...args), connectionRule: (...args: Parameters<SetBuyRule['execute']>) => app.get(SetBuyRule).execute(...args), createPanel: (...args: Parameters<RegisterPanel['execute']>) => app.get(RegisterPanel).execute(...args), createConnection: (...args: Parameters<RegisterConnection['execute']>) => app.get(RegisterConnection).execute(...args), funds: (...args: Parameters<DepositBudget['execute']>) => app.get(DepositBudget).execute(...args)
        };
        await app.get<Indexer>(INDEXER).syncTo(await chain.getBlockNumber());
        const markets = (await api.markets()).markets;
        if (markets.length < 2)
            throw new Error('Kontrat olaylarında iki pazar bulunmalı.');
        const log = (line: string) => process.stdout.write(`${line}\n`);
        const gasPrice = await chain.getGasPrice();
        // Monad charges the gas limit: ~150k gas per user tx with 20% margin.
        const ensureGas = async (user: UserEntity, txCount: number, value = 0n) => {
            const need = BigInt(txCount) * 150000n * gasPrice * 12n / 10n + value;
            const balance = await chain.getBalance(user.wallet as Address);
            if (balance >= need)
                return;
            const funding = await chain.fund(user.wallet as Address, need - balance);
            if (funding.gasTopup.status !== 'success')
                throw new Error(`${user.name}: gaz aktarılamadı.`);
            log(`${user.name}: +${funding.gasFunding.mon} MON gaz (${funding.tx.hash})`);
        };
        for (const config of DEMO_USERS) {
            let user = await db.getRepository(UserEntity).findOneBy({
                email: config.email
            });
            if (!user) {
                const registered = await auth.register({
                    email: config.email, password, name: config.name
                });
                log(`${config.name}: kayıt, gaz ${registered.gasTopup.status}`);
                user = await db.getRepository(UserEntity).findOneByOrFail({
                    id: registered.user.id
                });
            }
            else
                log(`${config.name}: mevcut, atlandı`);
            const panelMarket = markets[config.name === 'Elif' ? 1 : 0];
            const panels = await db.getRepository(PanelEntity).findBy({ userId: user.id, marketId: panelMarket.id });
            const connections = (await db.getRepository(ConnectionEntity).findBy({ userId: user.id })).filter(c => markets.some(m => m.id === c.marketId));
            const missingPanels = Math.max(0, config.panels - panels.length);
            const missingConnections = config.connections.filter(index => !connections.some(c => c.marketId === markets[index].id)).length;
            const unruled = panels.filter(p => (p.rule.mode !== 'auto' || p.rule.sellPercent !== 40)).length + connections.filter(c => c.rule.mode !== 'consumption' || c.rule.maxPrice.wei !== markets.find(m => m.id === c.marketId)!.cap.wei || c.rule.dailyBudget.wei !== '50000000000000000').length;
            const currentDeposit = BigInt(await chain.read('deposits', [user.wallet]));
            const needsDeposit = config.connections.length > 0 && currentDeposit < 50000000000000000n;
            const txCount = missingPanels * 2 + missingConnections * 2 + unruled + (needsDeposit ? 1 : 0);
            if (txCount === 0)
                continue;
            await ensureGas(user, txCount, needsDeposit ? 50000000000000000n - currentDeposit : 0n);
            const sell = {
                ...defaultSell(), mode: 'auto' as const, sellPercent: 40, minPrice: panelMarket.floor
            };
            for (const panel of panels.filter(p => (p.rule.mode !== 'auto' || p.rule.sellPercent !== 40)))
                await api.panelRule(user, panel.id, sell);
            for (let index = panels.length; index < config.panels; index++) {
                const created = await api.createPanel(user, {
                    marketId: panelMarket.id, name: `${config.name} çatı ${index + 1}`, capacityKwp: index === 0 ? 6 : 4, rule: sell
                });
                log(`${config.name}: panel ${created.panel.id} (${created.tx.hash})`);
            }
            for (const marketIndex of config.connections) {
                const market = markets[marketIndex];
                const buy = {
                    ...defaultBuy(), mode: 'consumption' as const, maxPrice: market.cap, dailyBudget: amount(50000000000000000n)
                };
                const connection = await db.getRepository(ConnectionEntity).findOneBy({
                    userId: user.id, marketId: market.id
                });
                if (!connection) {
                    const created = await api.createConnection(user, {
                        marketId: market.id, name: `${config.name} bağlantısı`, kind: 'home', rule: buy
                    });
                    log(`${config.name}: bağlantı ${created.connection.id} pazar ${market.id} (${created.tx.hash})`);
                }
                else if (connection.rule.mode !== buy.mode || connection.rule.maxPrice.wei !== buy.maxPrice.wei || connection.rule.dailyBudget.wei !== buy.dailyBudget.wei)
                    await api.connectionRule(user, connection.id, buy);
            }
            if (needsDeposit) {
                const first = await db.getRepository(ConnectionEntity).findOneByOrFail({
                    userId: user.id, marketId: markets[config.connections[0]].id
                });
                const deposit = await api.funds(user, {
                    connectionId: first.id, amount: amount(50000000000000000n - BigInt(await chain.read('deposits', [user.wallet])))
                });
                log(`${config.name}: deposit topped up to 0.05 MON (${deposit.tx.hash})`);
            }
        }
        const transactions = (chain as ViemChainGateway).spending.transactions;
        const totalWei = transactions.reduce((sum, tx) => sum + BigInt(tx.gasWei) + BigInt(tx.valueWei), 0n);
        if (totalWei > 1000000000000000000n)
            throw new Error('Seed harcama sınırı aşıldı.');
        const evidence = resolve(process.cwd(), 'evidence');
        mkdirSync(evidence, {
            recursive: true
        });
        writeFileSync(resolve(evidence, 'seed.json'), JSON.stringify({
            at: new Date().toISOString(), chainId: chain.chainId, contract: chain.address, totalWei: String(totalWei), transactions
        }, null, 2));
        process.stdout.write(`Dört demo kullanıcı ve zincir kayıtları hazır. İşlem: ${transactions.length}, toplam üst muhasebe: ${Number(totalWei) / 1e18} MON.\n`);
    }
    finally {
        await app.close();
    }
}
if (require.main === module)
    void seed().catch((error: any) => {
        // Only the API error code/message (Turkish, secret-free) is printed.
        const detail = error instanceof DomainError ? ` (${error.code}: ${error.message})` : error instanceof Error && /ortam|SEED_|pazar|gaz/i.test(error.message) ? ` (${error.message})` : '';
        process.stderr.write(`Seed tamamlanamadı${detail}; zincir, gaz ve ortam ayarlarını kontrol edin.\n`);
        process.exitCode = 1;
    });
