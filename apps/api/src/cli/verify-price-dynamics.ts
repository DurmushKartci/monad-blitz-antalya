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
import { demoMarketIds } from '../shared/config/demo-markets';
import { ViemChainGateway } from '../shared/chain/viem-chain.gateway';
import { DEMO_CONTROL, DemoControl } from '../shared/kernel/demo-control';
import { EventEntity } from '../shared/persistence/entities';
/** Four settlement windows; 0.8 MON task cap over recorded GPD5 baseline; all resources closed in finally. No env values printed. */
async function verifyTestnet() {
    process.env.INDEXER_ENABLED = 'true';
    process.env.DEMO_AUTOSTART = 'false';
    process.env.SECONDS_PER_SLOT = '1'; process.env.SETTLE_SECONDS = '30';
    process.env.MON_SPEND_LIMIT = '1.03'; process.env.PORT = '4100';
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
        const listed = (await get('/markets')).markets;
        assert.deepEqual(listed.map((m: any) => m.id), demoMarketIds());
        assert(listed.length === 2 && listed.every((m: any) => !['1','2'].includes(m.id)), 'Only new demo markets');
        assert.deepEqual(listed.map((m: any) => m.kind), ['site','osb']);
        const marketPath = `/markets/${listed[0].id}`;
        const before = (await get(marketPath)).market;
        assert(before, 'Seed market available');
        await get('/admin/demo/start', 'POST');
        const deadline = Date.now() + 155000;
        let windows: any[] = [];
        while (Date.now() < deadline) {
            await new Promise(resolve => setTimeout(resolve, 1000));
            const clock = await get('/clock'), market = (await get(marketPath)).market;
            samples.push({ clock, market: { supplyWh: market.supplyWh, currentPrice: market.currentPrice, chainPrice: market.chainPrice, projectedPrice: market.projectedPrice, projectedSupplyWh: market.projectedSupplyWh } });
            windows = await db.query(`SELECT DISTINCT "window" FROM pending_readings WHERE state='done' AND "window" >= $1 ORDER BY "window"`, [Math.floor(Date.parse(startedAt) / 30000)]);
            if (windows.length >= 4 && clock.slot >= 100 && (chain as ViemChainGateway).spending.transactions.filter(t => t.kind === 'recordConsumption').length >= 16) break;
            if (!clock.running) break;
        }
        await get('/admin/demo/stop', 'POST');
        await scheduler.onModuleDestroy();
        await app.get<Indexer>(INDEXER).syncTo(await chain.getBlockNumber());
        const after = (await get(marketPath)).market, clock = await get('/clock'), spend = await get('/admin/spend');
        const rows = await db.getRepository(EventEntity).createQueryBuilder('e').where('e.block_number::numeric > :startBlock', { startBlock: String(startBlock) }).getMany();
        const counts = rows.reduce<Record<string, number>>((o, r) => { o[r.event.type] = (o[r.event.type] || 0) + 1; return o; }, {});
        const transactions = (chain as ViemChainGateway).spending.transactions;
        const sessionWei = transactions.reduce((sum, tx) => sum + BigInt(tx.gasWei) + BigInt(tx.valueWei), 0n);
        const rawEvents = [];
        for (const tx of transactions) {
            const receipt = await (chain as ViemChainGateway).client.getTransactionReceipt({ hash: tx.hash });
            rawEvents.push(...receipt.logs.map(log => (chain as ViemChainGateway).decode(log)).filter((e): e is NonNullable<typeof e> => !!e));
        }
        const priceEvents = rawEvents.filter(e => e.eventName === 'PriceChanged').map(e => ({ marketId: String(e.args.marketId), price: String(e.args.pricePerKwh), hash: e.transactionHash }));
        const buys = rawEvents.filter(e => e.eventName === 'Bought' && e.args.isAuto).map(e => ({ marketId: String(e.args.marketId), wh: String(e.args.wh), hash: e.transactionHash }));
        const taskLedger = await db.query('SELECT at, category, wei, hash FROM spend_ledger ORDER BY at');
        evidence = { ...evidence, taskLedger, priceEvents, buys, startBlock: String(startBlock), windows, counts, before, after, clock, spend, initialSpend, sessionWei: String(sessionWei), transactions, samples };
        validateEvidence(evidence);

    } catch (error) {
        evidence = { ...evidence, failure: { code: (error as any).code || (error as any).name || 'UNKNOWN', check: (error as any).operator } };
        throw error;
    } finally {
        app.get<DemoControl>(DEMO_CONTROL).stop();
        await scheduler.onModuleDestroy(); await app.close();
        const dir = resolve(process.cwd(), 'evidence'); mkdirSync(dir, { recursive: true });
        writeFileSync(resolve(dir, 'gpd7-testnet.json'), JSON.stringify({ ...evidence, endedAt: new Date().toISOString(), serverClosed: true }, null, 2));
    }
}
function validateEvidence(evidence: any) {
    const { windows, counts, samples, before, after, clock, sessionWei, spend } = evidence;
    assert(windows.length >= 4, 'Four settlement windows');
    assert(clock.slot >= 96, 'At least one full demo day');
    const prices = evidence.priceEvents.filter((p: any) => p.marketId === before.id).map((p: any) => BigInt(p.price));
    prices.unshift(BigInt(before.currentPrice.wei));
    assert(prices.some((p: bigint, i: number) => i > 0 && p > prices[i-1]), 'Chain price rises');
    assert(prices.some((p: bigint, i: number) => i > 0 && p < prices[i-1]), 'Chain price falls');
    assert(evidence.buys.length >= 2, 'Two successful autoBuys');
    assert((counts.certificate || 0) > 0, 'Certificate issued');
    assert(!clock.running, 'Demo stopped'); assert(BigInt(sessionWei) <= 800000000000000000n, 'At most 0.8 MON');
    assert(BigInt(spend.lastHourWei) - BigInt(evidence.initialSpend.lastHourWei) <= 800000000000000000n, 'Reservations also within 0.8 MON');
    const taskWei = BigInt(spend.totalWei) - 231771380000000000n;
    assert(taskWei <= 800000000000000000n, 'Entire task including seed/markets <= 0.8 MON');
    console.log(JSON.stringify({ status: 'PASS', windows: windows.length, counts, sessionMon: Number(sessionWei) / 1e18, taskMon: Number(taskWei)/1e18, spend, buys: evidence.buys }));
}
/** Read-only recovery after an RPC error; does not turn failed acceptance into PASS. */
async function collectEvidence() {
    process.env.DEMO_AUTOSTART = 'false'; process.env.INDEXER_ENABLED = 'false';
    const dir = resolve(process.cwd(), 'evidence/gpd7-testnet.json');
    const previous = JSON.parse(readFileSync(dir, 'utf8'));
    const app = await NestFactory.create(AppModule, { logger: ['error'] });
    try {
        await app.listen(4100, '127.0.0.1');
        const chain = app.get<ViemChainGateway>(CHAIN_GATEWAY), db = app.get(DataSource);
        const taskLedger = await db.query('SELECT at, category, wei, hash FROM spend_ledger ORDER BY at');
        const live = taskLedger.filter((r: any) => new Date(r.at).getTime() >= Date.parse(previous.startedAt));
        const raw = [];
        for (const row of live.filter((r: any) => r.hash)) {
            const receipt = await chain.client.getTransactionReceipt({ hash: row.hash });
            raw.push(...receipt.logs.map(log => chain.decode(log)).filter((e): e is NonNullable<typeof e> => !!e));
        }
        const priceEvents = raw.filter(e => e.eventName === 'PriceChanged').map(e => ({ marketId: String(e.args.marketId), price: String(e.args.pricePerKwh), hash: e.transactionHash }));
        const buys = raw.filter(e => e.eventName === 'Bought' && e.args.isAuto).map(e => ({ marketId: String(e.args.marketId), wh: String(e.args.wh), hash: e.transactionHash }));
        const certificates = raw.filter(e => e.eventName === 'CertificateIssued').map(e => ({ no: String(e.args.no), wh: String(e.args.wh), hash: e.transactionHash }));
        const windows = await db.query(`SELECT "window", COUNT(*)::int AS readings FROM pending_readings WHERE state='done' AND "window">=$1 GROUP BY "window" ORDER BY "window"`,[Math.floor(Date.parse(previous.startedAt)/30000)]);
        const response = await fetch('http://127.0.0.1:4100/admin/spend', {headers:{'x-admin-token':process.env.ADMIN_TOKEN!}});
        assert(response.ok); const spend = await response.json();
        const evidence = {...previous, recoveredReadOnly: true, priceEvents, buys, certificates, windows, spend, taskLedger, taskWei: String(BigInt((spend as any).totalWei)-231771380000000000n), status:'BLOCKED', reason:'SPEND_LIMIT stopped acceptance before four windows', serverClosed:true};
        writeFileSync(dir,JSON.stringify(evidence,null,2));
        console.log(JSON.stringify({status:evidence.status,windows,buys,certificates,priceEvents,spend,taskWei:evidence.taskWei}));
    } finally { await app.close(); }
}
if (process.argv[2] === '--collect') void collectEvidence().catch(() => {console.error('Evidence collection failed');process.exitCode=1;});
else if (process.argv[2] === '--evidence') validateEvidence(JSON.parse(readFileSync(process.argv[3], 'utf8')));
else void verifyTestnet().catch((error: { code?: string; name?: string }) => {
    console.error(`Doğrulama hata türü: ${error.code || error.name || 'UNKNOWN'}`); process.exitCode = 1;
});
