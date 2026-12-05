import { NestFactory } from '@nestjs/core';
import { strict as assert } from 'node:assert';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { AppModule } from '../app.module';
import { INDEXER, Indexer } from '../modules/indexer/application/indexer.port';
import { IntervalScheduler } from '../modules/simulator/infrastructure/interval-scheduler';
import { CHAIN_GATEWAY, ChainGateway } from '../shared/chain/chain-gateway.port';
import { ViemChainGateway } from '../shared/chain/viem-chain.gateway';
import { EventEntity } from '../shared/persistence/entities';
/** Bounded live acceptance: three completed slots, real HTTP, then close every owned resource. */
async function verifyTestnet() {
    process.env.INDEXER_ENABLED = process.env.SIMULATOR_ENABLED = process.env.AUTOMATION_ENABLED = 'true';
    process.env.SLOT_SECONDS = '15';
    process.env.MON_SPEND_LIMIT = '0.5';
    const app = await NestFactory.create(AppModule, {
        logger: ['error', 'warn']
    });
    const scheduler = app.get(IntervalScheduler);
    const chain = app.get<ChainGateway>(CHAIN_GATEWAY);
    const db = app.get(DataSource);
    const startedAt = new Date().toISOString();
    const samples: unknown[] = [];
    let evidence: Record<string, unknown> = {
        startedAt, chainId: chain.chainId, contract: chain.address
    };
    try {
        const startBlock = await chain.getBlockNumber();
        await app.get<Indexer>(INDEXER).syncTo(startBlock);
        await app.listen(Number(process.env.PORT || 4100), '127.0.0.1');
        const market = async () => {
            const response = await fetch(`http://127.0.0.1:${process.env.PORT || 4100}/markets/1`);
            assert(response.ok, 'GET /markets/1');
            return response.json() as Promise<{
                market: {
                    supplyWh: number;
                    currentPrice: {
                        wei: string;
                    };
                };
            }>;
        };
        const before = await market();
        samples.push(before.market);
        const deadline = Date.now() + 105000;
        while (scheduler.completedSlots < 3 && Date.now() < deadline) {
            await new Promise(resolve => setTimeout(resolve, 1000));
            samples.push((await market()).market);
        }
        await scheduler.onModuleDestroy();
        await app.get<Indexer>(INDEXER).syncTo(await chain.getBlockNumber());
        const after = await market();
        samples.push(after.market);
        const rows = await db.getRepository(EventEntity).createQueryBuilder('e').where('e.block_number::numeric > :startBlock', {
            startBlock: String(startBlock)
        }).orderBy('e.block_number::numeric', 'ASC').addOrderBy('e.log_index', 'ASC').getMany();
        const counts = rows.reduce<Record<string, number>>((out, row) => {
            out[row.event.type] = (out[row.event.type] || 0) + 1;
            return out;
        }, {});
        const transactions = (chain as ViemChainGateway).spending.transactions;
        const gasWei = transactions.reduce((sum, tx) => sum + BigInt(tx.gasWei), 0n);
        evidence = {
            ...evidence, startBlock: String(startBlock), completedSlots: scheduler.completedSlots, counts, automaticTrades: rows.filter(row => row.event.type === 'trade' && row.event.data.isAuto).length, before: before.market, after: after.market, samples, gasWei: String(gasWei), transactions
        };
        assert(scheduler.completedSlots >= 3, 'Three completed slots');
        for (const type of ['production', 'poolDeposit', 'priceChanged', 'consumption', 'trade', 'certificate'])
            assert((counts[type] || 0) > 0, `Projected ${type}`);
        assert(Number(evidence.automaticTrades) > 0 && transactions.some(tx => tx.kind === 'autoBuy'), 'At least one real automatic purchase from this process');
        assert(samples.some((sample: any) => sample.supplyWh !== before.market.supplyWh), 'HTTP market supply changes');
        assert(samples.some((sample: any) => sample.currentPrice.wei !== before.market.currentPrice.wei), 'HTTP market price changes');
        console.log(JSON.stringify({
            status: 'PASS', slots: scheduler.completedSlots, counts, gasMon: Number(gasWei) / 1e18, hashes: transactions.map(tx => tx.hash)
        }));
    }
    catch (error) {
        const detail = error as {
            code?: string;
            name?: string;
        };
        evidence = {
            ...evidence, failure: {
                code: detail.code || detail.name || 'UNKNOWN'
            }
        };
        throw error;
    }
    finally {
        await scheduler.onModuleDestroy();
        await app.close();
        const dir = resolve(process.cwd(), 'evidence');
        mkdirSync(dir, {
            recursive: true
        });
        writeFileSync(resolve(dir, 'testnet.json'), JSON.stringify({
            ...evidence, endedAt: new Date().toISOString(), serverClosed: true
        }, null, 2));
    }
}
void verifyTestnet().catch((error: {
    code?: string;
    name?: string;
    message?: string;
}) => {
    console.error(`Doğrulama hata türü: ${error.code || error.name || 'UNKNOWN'}`);
    console.error('Testnet doğrulaması başarısız; evidence/testnet.json ve test kaydını inceleyin.');
    process.exitCode = 1;
});
