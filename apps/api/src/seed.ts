import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { DataSource } from 'typeorm';
import { AppModule } from './app.module';
import { AuthService } from './auth';
import { ApiService } from './api.service';
import { ChainService, amount } from './chain/chain.service';
import { ProjectionService } from './projection';
import { ConnectionEntity, PanelEntity, UserEntity } from './entities';
import { defaultBuy, defaultSell } from './projection';
import { required } from './config';
import { DEMO_USERS } from './demo';
import type { Address } from 'viem';
export async function seed() {
  // Never start background senders while seeding.
  process.env.INDEXER_ENABLED = process.env.SIMULATOR_ENABLED = process.env.AUTOMATION_ENABLED = 'false';
  const password = required('SEED_PASSWORD');
  if (password.length < 8 || Buffer.byteLength(password) > 72) throw new Error('SEED_PASSWORD 8 karakterden kısa veya 72 bayttan uzun olamaz.');
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error', 'warn'] });
  try {
    const db = app.get(DataSource), chain = app.get(ChainService), auth = app.get(AuthService), api = app.get(ApiService);
    await app.get(ProjectionService).syncTo(await chain.client.getBlockNumber());
    const markets = (await api.markets()).markets;
    if (markets.length < 2) throw new Error('Kontrat olaylarında iki pazar bulunmalı.');
    const log = (line: string) => process.stdout.write(`${line}\n`);
    const gasPrice = await chain.client.getGasPrice();
    // Monad charges the gas limit: ~150k gas per user tx with 20% margin.
    const ensureGas = async (user: UserEntity, txCount: number) => {
      const need = BigInt(txCount) * 150000n * gasPrice * 12n / 10n;
      const balance = await chain.client.getBalance({ address: user.wallet as Address });
      if (balance >= need) return;
      const funding = await chain.fund(user.wallet as Address, need - balance);
      if (funding.gasTopup.status !== 'success') throw new Error(`${user.name}: gaz aktarılamadı.`);
      log(`${user.name}: +${funding.gasFunding.mon} MON gaz (${funding.tx.hash})`);
    };
    for (const config of DEMO_USERS) {
      let user = await db.getRepository(UserEntity).findOneBy({ email: config.email });
      if (!user) {
        const registered = await auth.register({ email: config.email, password, name: config.name });
        log(`${config.name}: kayıt, gaz ${registered.gasTopup.status}`);
        user = await db.getRepository(UserEntity).findOneByOrFail({ id: registered.user.id });
      } else log(`${config.name}: mevcut, atlandı`);
      const panels = await db.getRepository(PanelEntity).findBy({ userId: user.id });
      const connections = await db.getRepository(ConnectionEntity).findBy({ userId: user.id });
      const missingPanels = Math.max(0, config.panels - panels.length);
      const missingConnections = config.connections.filter(index => !connections.some(c => c.marketId === markets[index].id)).length;
      const unruled = panels.filter(p => p.rule.mode !== 'auto').length + connections.filter(c => c.rule.mode === 'off').length;
      const needsDeposit = config.connections.length > 0 && BigInt(await chain.read('deposits', [user.wallet])) === 0n;
      const txCount = missingPanels * 2 + missingConnections * 2 + unruled + (needsDeposit ? 1 : 0);
      if (txCount === 0) continue;
      await ensureGas(user, txCount);
      const sell = { ...defaultSell(), mode: 'auto' as const, sellPercent: 80, minPrice: markets[0].floor };
      for (const panel of panels.filter(p => p.rule.mode !== 'auto')) await api.panelRule(user, panel.id, sell);
      for (let index = panels.length; index < config.panels; index++) {
        const created = await api.createPanel(user, { marketId: markets[0].id, name: `${config.name} çatı ${index + 1}`, capacityKwp: index === 0 ? 6 : 4, rule: sell });
        log(`${config.name}: panel ${created.panel.id} (${created.tx.hash})`);
      }
      for (const marketIndex of config.connections) {
        const market = markets[marketIndex];
        const buy = { ...defaultBuy(), mode: 'consumption' as const, maxPrice: market.cap, dailyBudget: amount(2000000000000000n) };
        const connection = await db.getRepository(ConnectionEntity).findOneBy({ userId: user.id, marketId: market.id });
        if (!connection) {
          const created = await api.createConnection(user, { marketId: market.id, name: `${config.name} bağlantısı`, kind: 'home', rule: buy });
          log(`${config.name}: bağlantı ${created.connection.id} pazar ${market.id} (${created.tx.hash})`);
        } else if (connection.rule.mode === 'off') await api.connectionRule(user, connection.id, buy);
      }
      if (needsDeposit) {
        const first = await db.getRepository(ConnectionEntity).findOneByOrFail({ userId: user.id, marketId: markets[config.connections[0]].id });
        const deposit = await api.funds(user, { connectionId: first.id, amount: amount(5000000000000000n) });
        log(`${config.name}: deposit 0.005 MON (${deposit.tx.hash})`);
      }
    }
    process.stdout.write('Dört demo kullanıcı ve zincir kayıtları hazır.\n');
  } finally { await app.close(); }
}
if (require.main === module) void seed().catch((error: any) => {
  // Only the API error code/message (Turkish, secret-free) is printed.
  const detail = error?.response?.error ? ` (${error.response.error.code}: ${error.response.error.message})` : error instanceof Error && /ortam|SEED_|pazar|gaz/i.test(error.message) ? ` (${error.message})` : '';
  process.stderr.write(`Seed tamamlanamadı${detail}; zincir, gaz ve ortam ayarlarını kontrol edin.\n`); process.exitCode = 1;
});
