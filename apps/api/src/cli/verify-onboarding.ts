import { NestFactory } from '@nestjs/core';
import { strict as assert } from 'node:assert';
import { randomBytes } from 'node:crypto';
import { writeFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { DataSource } from 'typeorm';
import { AppModule } from '../app.module';
import { DEMO_CLOCK, ClockPort } from '../modules/clock/application/clock.port';
import { INDEXER, Indexer } from '../modules/indexer/application/indexer.port';
import { RunAutoBuy } from '../modules/automation/application/run-auto-buy.usecase';
import { IntervalScheduler } from '../modules/simulator/infrastructure/interval-scheduler';
import { CHAIN_GATEWAY } from '../shared/chain/chain-gateway.port';
import { ViemChainGateway } from '../shared/chain/viem-chain.gateway';
import { DEMO_CONTROL, DemoControl } from '../shared/kernel/demo-control';
import { ReadingEntity, TradeEntity, CertificateEntity } from '../shared/persistence/entities';
/** Task cap includes every signer, funding transfers, deposits and reserved sends. No secrets in evidence. */
async function main() {
    process.env.DEMO_AUTOSTART = 'false'; process.env.INDEXER_ENABLED = 'false';
    process.env.PORT = '4104'; process.env.MON_SPEND_LIMIT = '0.4';
    process.env.MON_SPEND_LIMIT_PER_HOUR = '0.4'; process.env.ADMIN_TOKEN ||= randomBytes(32).toString('hex');
    const app = await NestFactory.create(AppModule, { logger: ['error', 'warn'] });
    const chain = app.get<ViemChainGateway>(CHAIN_GATEWAY), db = app.get(DataSource), scheduler = app.get(IntervalScheduler);
    const evidence: any = { startedAt: new Date().toISOString(), port: 4104, status: 'BLOCKED', taskCapWei: '400000000000000000' };
    try {
        await app.listen(4104, '127.0.0.1');
        const request = async (path: string, method = 'GET', body?: unknown, token?: string) => {
            const res = await fetch(`http://127.0.0.1:4104${path}`, { method, headers: {
                'content-type': 'application/json', 'x-admin-token': process.env.ADMIN_TOKEN!, ...(token ? { authorization: `Bearer ${token}` } : {})
            }, ...(body ? { body: JSON.stringify(body) } : {}) });
            const json = await res.json() as any;
            if (!res.ok) throw new Error(json.error?.code || `HTTP_${res.status}`);
            return json;
        };
        console.log('Indexing existing testnet state (read only).');
        await app.get<Indexer>(INDEXER).syncTo(await chain.getBlockNumber());
        evidence.initialSpend = await request('/admin/spend');
        assert(BigInt(evidence.initialSpend.totalWei) === 0n, 'Isolated task DB must have zero prior task spend');
        const registered = await request('/auth/register', 'POST', { email: `gpd10-${Date.now()}@example.invalid`, password: randomBytes(18).toString('hex'), name: 'GPD10 Demo' });
        evidence.registration = { userId: registered.user.id, wallet: registered.user.walletAddress, gasTopup: registered.gasTopup, onboarding: registered.onboarding };
        const account = await request(`/users/${registered.user.id}`, 'GET', undefined, registered.accessToken);
        evidence.account = { panels: account.panels.length, connections: account.connections.length, readings: account.readings.length + account.simulatedHistory.readings.length,
            simulatedReadings: account.simulatedHistory.readings.length, certificates: account.simulatedHistory.certificates.length,
            trades: account.simulatedHistory.recentTrades.length, dailySummaries: account.dailySummaries.length, noTx: [...account.simulatedHistory.readings, ...account.simulatedHistory.certificates, ...account.simulatedHistory.recentTrades].every((r: any) => !('tx' in r)) };
        console.log(JSON.stringify({ registration: evidence.registration, account: evidence.account }));
        assert.equal(registered.onboarding?.status, 'success', 'Onboarding must finish');
        assert.equal(evidence.account.panels, 1); assert.equal(evidence.account.connections, 1);
        assert.equal(evidence.account.simulatedReadings, 192); assert.equal(evidence.account.certificates, 30); assert(evidence.account.noTx); assert.equal(evidence.account.dailySummaries, 30);
        const startBlock = await chain.getBlockNumber(); evidence.startBlock = String(startBlock);
        evidence.before = (await request('/markets/3')).market;
        await request('/admin/demo/start', 'POST'); console.log('Demo started; observing for 120 seconds.');
        const deadline = Date.now() + 120000;
        while (Date.now() < deadline) {
            await new Promise(resolve => setTimeout(resolve, 1000));
            if (!(await request('/clock')).running) break;
        }
        await request('/admin/demo/stop', 'POST'); await scheduler.onModuleDestroy();
        evidence.clock = await request('/clock'); evidence.spend = await request('/admin/spend');
        evidence.after = (await request('/markets/3')).market;
        evidence.demoHistory = (await request('/markets/3/price-history?range=demoDay')).points;
        const raw = [];
        for (const tx of chain.spending.transactions) {
            const receipt = await chain.client.getTransactionReceipt({ hash: tx.hash });
            raw.push(...receipt.logs.map(log => chain.decode(log)).filter((e): e is NonNullable<typeof e> => !!e));
        }
        evidence.prices = raw.filter(e => e.eventName === 'PriceChanged' && String(e.args.marketId) === '3').map(e => ({ wei: String(e.args.pricePerKwh), hash: e.transactionHash }));
        evidence.autoBuys = raw.filter(e => e.eventName === 'Bought' && e.args.isAuto).map(e => ({ marketId: String(e.args.marketId), wh: String(e.args.wh), hash: e.transactionHash }));
        const prices = [BigInt(evidence.before.currentPrice.wei), ...evidence.prices.map((p: any) => BigInt(p.wei))];
        evidence.rise = prices.some((p, i) => i > 0 && p > prices[i - 1]);
        evidence.fall = prices.some((p, i) => i > 0 && p < prices[i - 1]);
        assert(!evidence.clock.running); assert(BigInt(evidence.spend.totalWei) <= 400000000000000000n);
        assert(evidence.autoBuys.length > 0, 'At least one successful autoBuy');
        assert(evidence.rise && evidence.fall, 'Chain price must rise and fall');
        evidence.status = 'PASS';
    } catch (error) {
        evidence.failure = error instanceof Error && /^[A-Z_0-9]+$/.test(error.message) ? error.message : (error as any).code || (error as any).name || 'UNKNOWN';
        process.exitCode = 1;
    } finally {
        app.get<DemoControl>(DEMO_CONTROL).stop(); await scheduler.onModuleDestroy();
        evidence.transactions = chain.spending.transactions;
        evidence.taskLedger = await db.query('SELECT category, wei, hash FROM spend_ledger ORDER BY at');
        evidence.totalWei = evidence.taskLedger.reduce((n: bigint, r: any) => n + BigInt(r.wei), 0n).toString();
        evidence.endedAt = new Date().toISOString(); await app.close(); evidence.serverClosed = true;
        writeFileSync(resolve(process.cwd(), 'evidence/gpd10-testnet.json'), JSON.stringify(evidence, null, 2));
        console.log(JSON.stringify({ status: evidence.status, failure: evidence.failure, rise: evidence.rise, fall: evidence.fall,
            autoBuys: evidence.autoBuys?.length, totalWei: evidence.totalWei, serverClosed: true }));
    }
}
async function autoOnly() {
    const path = resolve(process.cwd(), 'evidence/gpd10-autobuy.json');
    assert(!existsSync(path), 'One follow-up only');
    process.env.DEMO_AUTOSTART = 'false'; process.env.INDEXER_ENABLED = 'false';
    process.env.MON_SPEND_LIMIT = process.env.MON_SPEND_LIMIT_PER_HOUR = '0.4';
    const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error', 'warn'] });
    const chain = app.get<ViemChainGateway>(CHAIN_GATEWAY), db = app.get(DataSource), demo = app.get<ClockPort>(DEMO_CLOCK);
    const evidence: any = { startedAt: new Date().toISOString(), purpose: 'One bounded autoBuy follow-up; does not pass the failed two-minute acceptance', status: 'BLOCKED' };
    try {
        await app.get(IntervalScheduler).onModuleDestroy();
        const [before] = await db.query('SELECT COALESCE(sum(wei),0)::text AS wei FROM spend_ledger');
        assert(BigInt(before.wei) > 0n && BigInt(before.wei) < 400000000000000000n, 'Existing task budget only');
        evidence.beforeWei = before.wei;
        demo.start();
        await app.get(RunAutoBuy).execute((name, error) => {
            (evidence.failures ||= []).push({ name, code: (error as any).code || 'UNKNOWN' });
        }, '3');
        evidence.transactions = chain.spending.transactions;
        assert(evidence.transactions.some((t: any) => t.kind === 'autoBuy'), 'A real automatic purchase');
        evidence.status = 'AUTO_BUY_CONFIRMED';
    } finally {
        demo.stop();
        evidence.clock = demo.snapshot();
        evidence.transactions = chain.spending.transactions;
        const [spend] = await db.query('SELECT COALESCE(sum(wei),0)::text AS wei FROM spend_ledger');
        evidence.totalWei = spend.wei;
        assert(BigInt(spend.wei) <= 400000000000000000n);
        evidence.endedAt = new Date().toISOString(); await app.close(); evidence.serverClosed = true;
        writeFileSync(path, JSON.stringify(evidence, null, 2));
        console.log(JSON.stringify(evidence));
    }
}
void (process.argv.includes('--auto-only') ? autoOnly() : main()).catch(() => { console.error('GPD10 live verification failed before initialization.'); process.exitCode = 1; });
