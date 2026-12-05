import { randomBytes } from 'node:crypto';
import 'reflect-metadata';
import { firstValueFrom, take, toArray } from 'rxjs';
import { DataSource } from 'typeorm';
import { ConnectionEntity } from '../../src/modules/asset/infrastructure/connection.orm-entity';
import { PanelEntity } from '../../src/modules/asset/infrastructure/panel.orm-entity';
import { CertificateEntity } from '../../src/modules/certificate/infrastructure/certificate.orm-entity';
import { ProjectChainEvents } from '../../src/modules/indexer/application/project-chain-events.usecase';
import { IndexerStateEntity } from '../../src/modules/indexer/infrastructure/indexer-state.orm-entity';
import { TypeOrmProjectionStore } from '../../src/modules/indexer/infrastructure/typeorm-projection-store';
import { MarketEntity } from '../../src/modules/market/infrastructure/market.orm-entity';
import { SnapshotEntity } from '../../src/modules/market/infrastructure/snapshot.orm-entity';
import { StreamEvents } from '../../src/modules/realtime/application/stream-events.usecase';
import { EventEntity } from '../../src/modules/realtime/infrastructure/event.orm-entity';
import { InMemoryEventBus } from '../../src/modules/realtime/infrastructure/in-memory-event-bus';
import { TypeOrmEventHistory } from '../../src/modules/realtime/infrastructure/typeorm-event-history';
import { ReadingEntity } from '../../src/modules/simulator/infrastructure/reading.orm-entity';
import { GetPoolShare } from '../../src/modules/trading/application/get-pool-share.usecase';
import { TradeEntity } from '../../src/modules/trading/infrastructure/trade.orm-entity';
import { WalletBudgetEntity } from '../../src/modules/wallet/infrastructure/wallet-budget.orm-entity';
import { ChainEvent, ChainGateway } from '../../src/shared/chain/chain-gateway.port';
import { databaseOptions } from '../../src/shared/persistence/database.module';
describe('Transactional chain projection and SSE replay (local PostgreSQL)', () => {
    let db: DataSource;
    const address = `0x${randomBytes(20).toString('hex')}`;
    const owner = `0x${'12'.repeat(20)}`, base = BigInt(Date.now()), marketId = String(base), panelId = String(base + 1n), connectionId = String(base + 2n);
    const block = base + 10n, start = block - 1n, tx = `0x${'34'.repeat(32)}` as const;
    const cursorId = `chain:10143:${address}`;
    let events: ChainEvent[];
    const getLogs = jest.fn(async ({ fromBlock, toBlock }: {
        fromBlock: bigint;
        toBlock: bigint;
    }) => {
        if (toBlock - fromBlock > 1n)
            throw new Error('RPC range limited');
        return events.filter(event => event.blockNumber >= fromBlock && event.blockNumber <= toBlock);
    });
    const chain = {
        address, chainId: 10143, deployBlock: start, getLogs: (fromBlock: bigint, toBlock: bigint) => getLogs({
            fromBlock, toBlock
        }), getBlockTimestamp: async () => 1796457600n, meterAddress: () => owner
    } as unknown as ChainGateway;
    const bus = new InMemoryEventBus();
    const createProjection = () => new ProjectChainEvents(new TypeOrmProjectionStore(db), chain, bus, new GetPoolShare(chain));
    const event = (eventName: string, args: Record<string, unknown>, logIndex: number, blockNumber = block): ChainEvent => ({
        eventName, args, logIndex, blockNumber, transactionHash: tx
    });
    beforeAll(async () => {
        process.env.NODE_ENV = 'test';
        process.env.DATABASE_URL = 'postgresql://localhost:5432/gunes_payi_test';
        db = await new DataSource(databaseOptions()).initialize();
        events = [
            event('MarketCreated', {
                marketId: base, manager: owner, name: 'Synthetic projection market', kind: 0, refPricePerKwh: 1000n, refSupplyWh: 20000n, floorPerKwh: 400n, capPerKwh: 3000n
            }, 0),
            event('PanelRegistered', {
                panelId: BigInt(panelId), marketId: base, owner, capacityW: 6000n
            }, 1),
            event('ConnectionRegistered', {
                connId: BigInt(connectionId), marketId: base, owner, kind: 0
            }, 2),
            event('SellRuleSet', {
                panelId: BigInt(panelId), automatic: true, sellBps: 7000n, minPricePerKwh: 400n
            }, 3),
            event('BuyRuleSet', {
                connId: BigInt(connectionId), mode: 1, maxPricePerKwh: 3000n, dailyBudgetWei: 10000n, dailyTargetWh: 0n
            }, 4),
            event('Deposited', {
                user: owner, amount: 10000n
            }, 5),
            event('Withdrawn', {
                user: owner, amount: 1000n
            }, 6),
            event('Produced', {
                panelId: BigInt(panelId), marketId: base, owner, slot: 1900000n, wh: 1500n, toPoolWh: 1050n
            }, 7),
            event('Consumed', {
                connId: BigInt(connectionId), marketId: base, owner, slot: 1900000n, wh: 700n, burnedWh: 450n, shortfallWh: 250n
            }, 8),
            event('Bought', {
                marketId: base, buyer: owner, connId: BigInt(connectionId), wh: 250n, unitPrice: 1000n, cost: 250n, isAuto: true
            }, 9),
            event('PriceChanged', {
                marketId: base, supplyWh: 800n, pricePerKwh: 3000n
            }, 10),
            event('CertificateIssued', {
                no: base, owner, marketId: base, connId: BigInt(connectionId), wh: 450n
            }, 11),
        ];
    });
    afterAll(async () => {
        if (!db)
            return;
        await db.getRepository(EventEntity).delete({
            marketId
        });
        await db.getRepository(CertificateEntity).delete({
            marketId
        });
        await db.getRepository(TradeEntity).delete({
            marketId
        });
        await db.getRepository(SnapshotEntity).delete({
            marketId
        });
        await db.getRepository(ReadingEntity).delete({
            marketId
        });
        await db.getRepository(PanelEntity).delete({
            marketId
        });
        await db.getRepository(ConnectionEntity).delete({
            marketId
        });
        await db.getRepository(MarketEntity).delete({
            id: marketId
        });
        await db.getRepository(IndexerStateEntity).delete({
            id: cursorId
        });
        await db.getRepository(WalletBudgetEntity).delete({
            wallet: owner
        });
        await db.destroy();
    });
    it('adapts RPC ranges, projects all data, resumes without duplication and replays typed SSE', async () => {
        const projection = createProjection();
        const live: any[] = [];
        const subscription = bus.subscribe(message => live.push(message));
        await projection.syncTo(block + 2n);
        expect(getLogs).toHaveBeenCalledTimes(3);
        expect((await db.getRepository(MarketEntity).findOneByOrFail({
            id: marketId
        })).supplyWh).toBe(800);
        expect((await db.getRepository(PanelEntity).findOneByOrFail({
            id: panelId
        })).rule.sellPercent).toBe(70);
        expect((await db.getRepository(ConnectionEntity).findOneByOrFail({
            id: connectionId
        })).rule.deposit.wei).toBe('8750');
        const shortfall = await db.getRepository(ReadingEntity).findOneByOrFail({
            marketId, kind: 'consumption'
        });
        expect(shortfall.shortfallWh).toBe(0);
        expect(shortfall.handled).toBe(true);
        expect(live.map(message => message.type)).toEqual(['production', 'consumption', 'trade', 'priceChanged', 'certificate']);
        expect(live[0].data).not.toHaveProperty('handled');
        expect(live[0].data).not.toHaveProperty('shortfallWh');
        const replay = await firstValueFrom(new StreamEvents(bus, new TypeOrmEventHistory(db)).execute(marketId, `${block}:8`).pipe(take(3), toArray()));
        expect(replay.map(frame => (frame.data as any).type)).toEqual(['trade', 'priceChanged', 'certificate']);
        expect(replay[0].id).toBe(`${block}:9`);
        const restarted = createProjection();
        await restarted.syncTo(block + 2n);
        expect(getLogs).toHaveBeenCalledTimes(3);
        expect(await db.getRepository(EventEntity).countBy({
            marketId
        })).toBe(5);
        subscription();
        await projection.stop();
        await restarted.stop();
    });
    it('rolls back projections and cursor together, then retries the failed chunk', async () => {
        const projection = createProjection(), next = block + 3n;
        events = [event('Produced', {
                panelId: BigInt(panelId), marketId: base, owner, slot: 1900001n, wh: 500n, toPoolWh: 350n
            }, 0, next), event('PriceChanged', {
                marketId: base, supplyWh: -1n, pricePerKwh: 1000n
            }, 1, next)];
        await expect(projection.syncTo(next)).rejects.toThrow();
        expect(await db.getRepository(ReadingEntity).countBy({
            id: `${next}:0`
        })).toBe(0);
        expect((await db.getRepository(IndexerStateEntity).findOneByOrFail({
            id: cursorId
        })).lastBlock).toBe(String(block + 2n));
        events[1].args.supplyWh = 1200n;
        await projection.syncTo(next);
        expect(await db.getRepository(ReadingEntity).countBy({
            id: `${next}:0`
        })).toBe(1);
        expect((await db.getRepository(IndexerStateEntity).findOneByOrFail({
            id: cursorId
        })).lastBlock).toBe(String(next));
        await projection.stop();
    });
});
