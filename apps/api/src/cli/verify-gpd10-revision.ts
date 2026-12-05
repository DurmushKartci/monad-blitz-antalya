import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { randomBytes } from 'node:crypto';
import { existsSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { DataSource } from 'typeorm';
import { AppModule } from '../app.module';
import { INDEXER, Indexer } from '../modules/indexer/application/indexer.port';
import { IntervalScheduler } from '../modules/simulator/infrastructure/interval-scheduler';
import { CHAIN_GATEWAY } from '../shared/chain/chain-gateway.port';
import { ViemChainGateway } from '../shared/chain/viem-chain.gateway';
import { DEMO_CONTROL, DemoControl } from '../shared/kernel/demo-control';
import { SPEND_LEDGER, SpendLedger } from '../shared/kernel/spend-ledger.port';
import { fail } from '../shared/kernel/errors';
const evidencePath = resolve(process.cwd().endsWith('/apps/api') ? process.cwd() : resolve(process.cwd(), 'apps/api'), 'evidence/gpd10-revision.json');
async function main() {
    if (existsSync(evidencePath)) throw new Error('Evidence exists; a new spend requires a separate authorized revision.');
    process.env.DEMO_AUTOSTART = 'false'; process.env.INDEXER_ENABLED = 'false';
    process.env.PORT = '4104'; process.env.SECONDS_PER_SLOT = '1'; process.env.SETTLE_SECONDS = '60';
    // Existing task spend is retained. The ledger wrapper below enforces this revision's separate cap.
    process.env.MON_SPEND_LIMIT = process.env.MON_SPEND_LIMIT_PER_HOUR = '1.5';
    process.env.ADMIN_TOKEN = randomBytes(32).toString('hex');
    const app = await NestFactory.create(AppModule, { logger: ['error', 'warn'] });
    const db = app.get(DataSource), chain = app.get<ViemChainGateway>(CHAIN_GATEWAY), scheduler = app.get(IntervalScheduler);
    const evidence: any = { startedAt: new Date().toISOString(), capWei: '500000000000000000', settleSeconds: 60, status: 'BLOCKED' };
    const get = async (path: string, method = 'GET') => {
        const res = await fetch(`http://127.0.0.1:4104${path}`, { method, headers: { 'x-admin-token': process.env.ADMIN_TOKEN! } });
        if (!res.ok) throw new Error(`HTTP_${res.status}`);
        return res.json() as Promise<any>;
    };
    try {
        const ledger = app.get<SpendLedger>(SPEND_LEDGER), baseline = await ledger.summary();
        evidence.initialSpend = baseline;
        writeFileSync(evidencePath, JSON.stringify(evidence, null, 2));
        const reserve = ledger.reserve.bind(ledger);
        ledger.reserve = async (wei, category, hourlyLimit) => {
            const current = await ledger.summary();
            if (BigInt(current.totalWei) - BigInt(baseline.totalWei) + wei > 500000000000000000n)
                fail('SPEND_LIMIT', 'GPD10 düzeltme bütçesi doldu.');
            return reserve(wei, category, hourlyLimit);
        };
        await app.listen(4104, '127.0.0.1');
        await app.get<Indexer>(INDEXER).syncTo(await chain.getBlockNumber());
        evidence.before = (await get('/markets/3')).market;
        evidence.pendingBefore = await db.query('SELECT state,count(*)::int AS count,sum(wh)::text AS wh FROM pending_readings GROUP BY state');
        const [start] = await db.query('SELECT COALESCE(max("window"),0)::bigint::text AS n FROM pending_readings WHERE state=\'done\'');
        await get('/admin/demo/start', 'POST');
        console.log(JSON.stringify({ started: true, beforeSupply: evidence.before.supplyWh, beforePrice: evidence.before.currentPrice, pending: evidence.pendingBefore }));
        const deadline = Date.now() + 420000;
        evidence.samples = [];
        while (Date.now() < deadline) {
            await new Promise(resolve => setTimeout(resolve, 10000));
            const clock = await get('/clock');
            const windows = await db.query('SELECT "window",count(*)::int AS count FROM pending_readings WHERE state IN (\'done\',\'batch\') AND "window">$1 GROUP BY "window" HAVING bool_and(state=\'done\') ORDER BY "window"', [start.n]);
            evidence.windows = windows;
            evidence.samples.push({ at: new Date().toISOString(), clock, windows, transactions: chain.spending.transactions.length });
            console.log(JSON.stringify({ slot: clock.slot, running: clock.running, windows: windows.length, transactions: chain.spending.transactions.length }));
            if (!clock.running || (clock.slot >= 240 && windows.length >= 4)) break;
        }
        await get('/admin/demo/stop', 'POST'); await scheduler.onModuleDestroy();
        evidence.after = (await get('/markets/3')).market;
        const raw = [];
        for (const tx of chain.spending.transactions) {
            const receipt = await chain.client.getTransactionReceipt({ hash: tx.hash });
            raw.push(...receipt.logs.map(log => chain.decode(log)).filter((e): e is NonNullable<typeof e> => !!e));
        }
        evidence.prices = raw.filter(e => e.eventName === 'PriceChanged' && String(e.args.marketId) === '3')
            .map(e => ({ marketId: String(e.args.marketId), wei: String(e.args.pricePerKwh), hash: e.transactionHash }));
        evidence.autoBuys = raw.filter(e => e.eventName === 'Bought' && e.args.isAuto)
            .map(e => ({ marketId: String(e.args.marketId), wh: String(e.args.wh), hash: e.transactionHash }));
        const prices = [BigInt(evidence.before.currentPrice.wei), ...evidence.prices.map((p: any) => BigInt(p.wei))];
        evidence.rise = prices.some((p,i) => i>0 && p>prices[i-1]); evidence.fall = prices.some((p,i) => i>0 && p<prices[i-1]);
        if (evidence.rise && evidence.fall && evidence.autoBuys.length && evidence.windows.length >= 4) evidence.status = 'PASS';
    } catch(error) { evidence.failure = (error as any).code || (error as any).name || 'UNKNOWN'; }
    finally {
        app.get<DemoControl>(DEMO_CONTROL).stop(); await scheduler.onModuleDestroy();
        evidence.clock = await get('/clock').catch(() => ({ running: false }));
        evidence.finalSpend = await app.get<SpendLedger>(SPEND_LEDGER).summary();
        evidence.revisionWei = String(BigInt(evidence.finalSpend.totalWei) - BigInt(evidence.initialSpend.totalWei));
        evidence.transactions = chain.spending.transactions;
        await app.close(); evidence.serverClosed = true; evidence.endedAt = new Date().toISOString();
        writeFileSync(evidencePath, JSON.stringify(evidence,null,2));
        console.log(JSON.stringify({ status:evidence.status,rise:evidence.rise,fall:evidence.fall,autoBuys:evidence.autoBuys?.length,windows:evidence.windows?.length,revisionWei:evidence.revisionWei,closed:true }));
        if(evidence.status !== 'PASS') process.exitCode=1;
    }
}
/** Recover receipts read-only after evidence output failure; never rerun the demo. */
async function collect() {
    process.env.DEMO_AUTOSTART = 'false'; process.env.INDEXER_ENABLED = 'false';
    const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error'] });
    try {
        await app.get(IntervalScheduler).onModuleDestroy();
        const db = app.get(DataSource), chain = app.get<ViemChainGateway>(CHAIN_GATEWAY);
        const rows = await db.query("SELECT at,category,wei,hash FROM spend_ledger WHERE at > '2026-12-05 11:40:00+00' ORDER BY at");
        const events = [];
        for(const tx of rows.filter((t: any) => t.hash)) {
            const receipt = await chain.client.getTransactionReceipt({hash:tx.hash});
            events.push(...receipt.logs.map(log => chain.decode(log)).filter((e): e is NonNullable<typeof e> => !!e));
        }
        const prices = events.filter(e => e.eventName === 'PriceChanged' && String(e.args.marketId)==='3')
            .map(e => ({marketId:String(e.args.marketId),wei:String(e.args.pricePerKwh),hash:e.transactionHash}));
        const sequence = [3000000000000000n,...prices.map(p => BigInt(p.wei))];
        const autoBuys = events.filter(e => e.eventName === 'Bought' && e.args.isAuto)
            .map(e => ({marketId:String(e.args.marketId),wh:String(e.args.wh),hash:e.transactionHash}));
        const evidence = {status:'BLOCKED', recoveredReadOnly:true, reason:'SPEND_LIMIT before four completed settlement windows; stale pending readings increased metering volume and refilled the pool',
            outputFailure:'Initial run used a cwd-relative evidence path; app and scheduler were closed before the output error. Recovered from persistent ledger and receipts.',
            before:{supplyWh:2000,priceWei:'3000000000000000',source:'Initial HTTP sample retained in terminal output'},
            pendingBefore:[{state:'batch',count:3,wh:124270},{state:'pending',count:28,wh:407595}],
            settleSeconds:60, finalSlot:167, capWei:'500000000000000000',
            revisionWei:rows.reduce((n:bigint,r:any) => n+BigInt(r.wei),0n).toString(),
            ledger:rows,prices,autoBuys,rise:sequence.some((p,i) => i>0 && p>sequence[i-1]),fall:sequence.some((p,i) => i>0 && p<sequence[i-1]),
            completedWindows:await db.query('SELECT "window",count(*)::int AS count FROM pending_readings WHERE state IN (\'done\',\'batch\') AND "window">29941169 GROUP BY "window" HAVING bool_and(state=\'done\') ORDER BY "window"'),
            windows:await db.query('SELECT "window",state,count(*)::int AS count,sum(wh)::text AS wh FROM pending_readings WHERE "window">29941169 GROUP BY "window",state ORDER BY "window",state'),
            after:await db.query("SELECT id,supply_wh,current_price FROM markets WHERE id IN ('3','5')"),
            clock: { running: false, source: 'Original polling stopped at slot 167 after SPEND_LIMIT; recovery started with autostart false' }, serverClosed:true, endedAt:new Date().toISOString()};
        writeFileSync(evidencePath,JSON.stringify(evidence,null,2));
        console.log(JSON.stringify({status:evidence.status,revisionWei:evidence.revisionWei,rise:evidence.rise,fall:evidence.fall,autoBuys:evidence.autoBuys.length,windows:evidence.windows}));
    } finally {await app.close();}
}
void (process.argv.includes('--collect') ? collect() : main()).catch(() => { console.error('Revision verification failed.'); process.exitCode=1; });
