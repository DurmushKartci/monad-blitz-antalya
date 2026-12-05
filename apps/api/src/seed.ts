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
    const configs = [{ name: 'Ayşe', email: 'ayse@example.invalid', panels: 2, connections: [] as number[] }, { name: 'Mehmet', email: 'mehmet@example.invalid', panels: 0, connections: [0] }, { name: 'Elif', email: 'elif@example.invalid', panels: 1, connections: [0] }, { name: 'Can', email: 'can@example.invalid', panels: 0, connections: [0, 1] }];
    for (const config of configs) {
      let user = await db.getRepository(UserEntity).findOneBy({ email: config.email });
      if (!user) {
        const registered = await auth.register({ email: config.email, password, name: config.name });
        if (registered.gasTopup.status !== 'success') throw new Error(`${config.name}: gaz aktarımı başarısız; bakiye sağlandıktan sonra seed tekrar çalıştırılabilir.`);
        user = await db.getRepository(UserEntity).findOneByOrFail({ id: registered.user.id });
      }
      if (await chain.client.getBalance({ address: user.wallet as `0x${string}` }) === 0n) {
        const funding = await chain.fund(user.wallet as `0x${string}`);
        if (funding.gasTopup.status !== 'success') throw new Error('Mevcut demo cüzdanına gaz aktarılamadı.');
      }
      const panels = await db.getRepository(PanelEntity).countBy({ userId: user.id });
      for (let index = panels; index < config.panels; index++) {
        await api.createPanel(user, { marketId: markets[0].id, name: `${config.name} çatı ${index + 1}`, capacityKwp: index === 0 ? 6 : 4, rule: { ...defaultSell(), mode: 'auto', sellPercent: 80, minPrice: markets[0].floor } });
      }
      for (const marketIndex of config.connections) {
        const market = markets[marketIndex];
        let connection = await db.getRepository(ConnectionEntity).findOneBy({ userId: user.id, marketId: market.id });
        if (!connection) connection = (await api.createConnection(user, { marketId: market.id, name: `${config.name} bağlantısı`, kind: 'home', rule: { ...defaultBuy(), mode: 'consumption', maxPrice: market.cap, dailyBudget: amount(2000000000000000n) } })).connection;
        if (BigInt(connection.rule.deposit.wei) === 0n) await api.funds(user, { connectionId: connection.id, amount: amount(5000000000000000n) });
      }
    }
    process.stdout.write('Dört demo kullanıcı ve zincir kayıtları hazır.\n');
  } finally { await app.close(); }
}
if (require.main === module) void seed().catch(() => { process.stderr.write('Seed tamamlanamadı; zincir, gaz ve ortam ayarlarını kontrol edin.\n'); process.exitCode = 1; });
