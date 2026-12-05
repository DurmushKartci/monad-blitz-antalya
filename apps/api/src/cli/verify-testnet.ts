import { NestFactory } from '@nestjs/core';
import { strict as assert } from 'node:assert';
import { randomBytes } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { AppModule } from '../app.module';
import { INDEXER, Indexer } from '../modules/indexer/application/indexer.port';
import { IntervalScheduler } from '../modules/simulator/infrastructure/interval-scheduler';
import { CHAIN_GATEWAY, ChainGateway } from '../shared/chain/chain-gateway.port';
import { ViemChainGateway } from '../shared/chain/viem-chain.gateway';
import { DEMO_CONTROL, DemoControl } from '../shared/kernel/demo-control';
import { EventEntity } from '../shared/persistence/entities';
/** Two real settlement windows, 0.5 MON cap, all resources closed in finally. No env values printed. */
async function verifyTestnet() {
    process.env.INDEXER_ENABLED = 'true';
    process.env.DEMO_AUTOSTART = 'false';
    process.env.SECONDS_PER_SLOT = '1'; process.env.SETTLE_SECONDS = '30';
    process.env.MON_SPEND_LIMIT = '0.5'; process.env.PORT = '4100';
    process.env.ADMIN_TOKEN ||= randomBytes(32).toString('hex');
    const app = await NestFactory.create(AppModule, { logger: ['error', 'warn'] });
    const scheduler = app.get(IntervalScheduler), chain = app.get<ChainGateway>(CHAIN_GATEWAY), db = app.get(DataSource);
    const startedAt = new Date().toISOString(), samples: any[] = [];
    let evidence: Record<string, unknown> = { startedAt, contract: chain.address };
    try {
        const startBlock = await chain.getBlockNumber();
        await app.get<Indexer>(INDEXER).syncTo(startBlock);
        await app.listen(4100, '127.0.0.1');
        const get = async (path: string, method = 'GET') => {
            const response = await fetch(`http://127.0.0.1:4100${path}`, { method, headers: { 'x-admin-token': process.env.ADMIN_TOKEN! } });
            assert(response.ok, `${method} ${path}`); return response.json() as Promise<any>;
        };
        const initialSpend = await get('/admin/spend');
        const before = (await get('/markets/1')).market;
        assert(before, 'Seed market available');
        await get('/admin/demo/start', 'POST');
        const deadline = Date.now() + 85000;
        let windows: any[] = [];
        while (Date.now() < deadline) {
            await new Promise(resolve => setTimeout(resolve, 1000));
            const clock = await get('/clock'), market = (await get('/markets/1')).market;
            samples.push({ clock, market: { supplyWh: market.supplyWh, currentPrice: market.currentPrice, chainPrice: market.chainPrice, projectedPrice: market.projectedPrice, projectedSupplyWh: market.projectedSupplyWh } });
            windows = await db.query(`SELECT DISTINCT "window" FROM pending_readings WHERE state='done' AND "window" >= $1 ORDER BY "window"`, [Math.floor(Date.parse(startedAt) / 30000)]);
            if (windows.length >= 2 && (chain as ViemChainGateway).spending.transactions.filter(t => t.kind === 'recordConsumption').length >= 8) break;
            if (!clock.running) break;
        }
        await get('/admin/demo/stop', 'POST');
        await scheduler.onModuleDestroy();
        await app.get<Indexer>(INDEXER).syncTo(await chain.getBlockNumber());
        const after = (await get('/markets/1')).market, clock = await get('/clock'), spend = await get('/admin/spend');
        const rows = await db.getRepository(EventEntity).createQueryBuilder('e').where('e.block_number::numeric > :startBlock', { startBlock: String(startBlock) }).getMany();
        const counts = rows.reduce<Record<string, number>>((o, r) => { o[r.event.type] = (o[r.event.type] || 0) + 1; return o; }, {});
        const transactions = (chain as ViemChainGateway).spending.transactions;
        const sessionWei = transactions.reduce((sum, tx) => sum + BigInt(tx.gasWei) + BigInt(tx.valueWei), 0n);
        evidence = { ...evidence, startBlock: String(startBlock), windows, counts, before, after, clock, spend, initialSpend, sessionWei: String(sessionWei), transactions, samples };
        validateEvidence(evidence);

    } catch (error) {
        evidence = { ...evidence, failure: { code: (error as any).code || (error as any).name || 'UNKNOWN', check: (error as any).operator } };
        throw error;
    } finally {
        app.get<DemoControl>(DEMO_CONTROL).stop();
        await scheduler.onModuleDestroy(); await app.close();
        const dir = resolve(process.cwd(), 'evidence'); mkdirSync(dir, { recursive: true });
        writeFileSync(resolve(dir, 'testnet.json'), JSON.stringify({ ...evidence, endedAt: new Date().toISOString(), serverClosed: true }, null, 2));
    }
}
function validateEvidence(evidence: any) {
    const { windows, counts, samples, before, after, clock, sessionWei, spend } = evidence;
    assert(windows.length >= 2, 'Two settlement windows');
    for (const type of ['production', 'poolDeposit', 'consumption']) assert((counts[type] || 0) > 0, `Projected ${type}`);
    assert(samples.some((s: any) => s.market.projectedSupplyWh !== before.supplyWh), 'Projected supply flows over HTTP');
    assert(after.supplyWh !== before.supplyWh, 'Chain supply changes');
    const priceAtFloor = before.currentPrice.wei === before.floor.wei;
    if (priceAtFloor) assert(after.currentPrice.wei === after.floor.wei, 'Price remains at contract floor as supply increases');
    else assert(samples.some((s: any) => s.market.currentPrice.wei !== before.currentPrice.wei), 'Chain price changes');
    assert(!clock.running, 'Demo stopped'); assert(BigInt(sessionWei) <= 500000000000000000n, 'At most 0.5 MON');
    assert(BigInt(spend.lastHourWei) - BigInt(evidence.initialSpend.lastHourWei) <= 500000000000000000n, 'Reservations also within 0.5 MON');
    console.log(JSON.stringify({ status: 'PASS', windows: windows.length, counts, sessionMon: Number(sessionWei) / 1e18, spend, priceAtFloor }));
}
if (process.argv[2] === '--evidence') validateEvidence(JSON.parse(readFileSync(process.argv[3], 'utf8')));
else void verifyTestnet().catch((error: { code?: string; name?: string }) => {
    console.error(`Doğrulama hata türü: ${error.code || error.name || 'UNKNOWN'}`); process.exitCode = 1;
});
