import type { ClockPort } from '../../clock/application/clock.port';
import type { ServerEvent } from '../../../../../../packages/shared/src/events';
import type { PublicUser } from '../../../../../../packages/shared/src/types';
import { ChainEvent, ChainGateway } from '../../../shared/chain/chain-gateway.port';
import { amount, safeNumber, txRef } from '../../../shared/kernel/units';
import { defaultBuy, defaultSell } from '../../asset/application/default-rules';
import { publicUser } from '../../identity/application/user-view';
import { EventBus } from '../../realtime/application/event-bus.port';
import type { PoolShareReader as GetPoolShare } from '../../trading/application/trading.port';
import { ProjectionStore, ProjectionTransaction } from '../domain/projection-store.port';
const kinds = ['site', 'apartman', 'fabrika', 'osb'] as const;
const connectionKinds = ['home', 'shop', 'facility'] as const;
export class ProjectChainEvents {
    private serial: Promise<unknown> = Promise.resolve();
    private stopping = false;
    constructor(private readonly store: ProjectionStore, private readonly chain: ChainGateway, private readonly bus: EventBus, private readonly shares: GetPoolShare, private readonly demo?: ClockPort) {
    }
    async stop() {
        this.stopping = true;
        await this.serial.catch(() => undefined);
    }
    syncTo(block: bigint): Promise<void> {
        const next = this.serial.catch(() => undefined).then(() => this.syncBlocks(block));
        this.serial = next;
        return next;
    }
    private async syncBlocks(target: bigint) {
        const cursorId = `chain:${this.chain.chainId}:${this.chain.address.toLowerCase()}`;
        const state = await this.store.cursor(cursorId);
        let from = state ? BigInt(state) + 1n : this.chain.deployBlock;
        // Start wider on authenticated RPCs; retain the server-supported range after a rejection.
        let chunk = 1000n;
        while (from <= target && !this.stopping) {
            let to = from + chunk - 1n < target ? from + chunk - 1n : target;
            let logs: ChainEvent[];
            for (;;) {
                try {
                    logs = await this.chain.getLogs(from, to);
                    break;
                }
                catch (error) {
                    if (to === from)
                        throw error;
                    to = from + (to - from) / 2n;
                    chunk = to - from + 1n;
                }
            }
            const events = logs!
                .sort((a, b) => a.blockNumber === b.blockNumber ? a.logIndex - b.logIndex : a.blockNumber < b.blockNumber ? -1 : 1);
            const timestamps = new Map<string, string>();
            for (const event of events)
                if (!timestamps.has(String(event.blockNumber))) {
                    const timestamp = await this.chain.getBlockTimestamp(event.blockNumber);
                    timestamps.set(String(event.blockNumber), new Date(Number(timestamp) * 1000).toISOString());
                }
            const published: ServerEvent[] = [];
            await this.store.transaction(async (manager) => {
                for (const event of events) {
                    const message = await this.project(manager, event, timestamps.get(String(event.blockNumber))!);
                    if (message) {
                        await manager.save('Event', {
                            id: message.id, blockNumber: String(event.blockNumber), logIndex: event.logIndex, marketId: message.marketId, event: message
                        });
                        published.push(message);
                    }
                }
                await manager.save('IndexerState', {
                    id: cursorId, lastBlock: String(to)
                });
            });
            published.forEach(event => this.bus.publish(event));
            from = to + 1n;
        }
    }
    async identity(manager: ProjectionTransaction, wallet: string): Promise<PublicUser> {
        const user = await manager.findOneBy('User', {
            wallet: wallet.toLowerCase()
        });
        return user ? publicUser(user) : {
            id: wallet.toLowerCase(), name: 'Zincir kullanıcısı', walletAddress: wallet
        };
    }
    private async project(db: ProjectionTransaction, event: ChainEvent, at: string): Promise<ServerEvent | undefined> {
        const a = event.args, id = `${event.blockNumber}:${event.logIndex}`, marketId = String(a.marketId ?? ''), tx = txRef(event.transactionHash);
        const envelope = (type: ServerEvent['type'], data: unknown): ServerEvent => ({
            id, type, marketId, at, data
        } as ServerEvent);
        switch (event.eventName) {
            case 'MarketCreated': {
                let fields = a;
                if (fields.refPricePerKwh === undefined)
                    fields = {
                        ...a, ...await this.chain.marketFields(BigInt(marketId), event.blockNumber)
                    };
                const market = {
                    id: marketId, chainId: marketId, name: String(fields.name), kind: kinds[Number(fields.kind)], manager: await this.identity(db, fields.manager), refPrice: amount(fields.refPricePerKwh), refSupplyWh: safeNumber(fields.refSupplyWh), floor: amount(fields.floorPerKwh), cap: amount(fields.capPerKwh), supplyWh: 0, currentPrice: amount(fields.capPerKwh), updatedAt: at
                };
                await db.upsert('Market', market, ['id']);
                break;
            }
            case 'PanelRegistered': {
                const panelId = String(a.panelId), owner = await this.identity(db, a.owner);
                await db.upsert('Panel', {
                    id: panelId, chainId: panelId, userId: owner.id, marketId, name: `Panel ${panelId}`, capacityKwp: safeNumber(a.capacityW) / 1000, meterAddress: this.chain.meterAddress(), approved: true, rule: defaultSell()
                }, ['id']);
                break;
            }
            case 'ConnectionRegistered': {
                const connectionId = String(a.connId ?? a.connectionId), owner = await this.identity(db, a.owner);
                const budget = await db.findOneBy('WalletBudget', {
                    wallet: owner.walletAddress.toLowerCase()
                });
                await db.upsert('Connection', {
                    id: connectionId, chainId: connectionId, userId: owner.id, marketId, name: `Bağlantı ${connectionId}`, kind: connectionKinds[Number(a.kind)], approved: true, rule: {
                        ...defaultBuy(), deposit: amount(budget?.amountWei || '0')
                    }
                }, ['id']);
                break;
            }
            case 'SellRuleSet': {
                const panel = await db.findOneByOrFail('Panel', {
                    chainId: String(a.panelId)
                });
                panel.rule = {
                    mode: a.automatic ? 'auto' : 'manual', sellPercent: Number(a.sellBps) / 100, minPrice: amount(a.minPricePerKwh)
                };
                await db.save('Panel', panel);
                break;
            }
            case 'BuyRuleSet': {
                const conn = await db.findOneByOrFail('Connection', {
                    chainId: String(a.connId ?? a.connectionId)
                });
                conn.rule = {
                    mode: (['off', 'consumption', 'daily_target'] as const)[Number(a.mode)], maxPrice: amount(a.maxPricePerKwh), dailyBudget: amount(a.dailyBudgetWei), dailyTargetWh: safeNumber(a.dailyTargetWh), deposit: conn.rule.deposit
                };
                await db.save('Connection', conn);
                break;
            }
            case 'Deposited':
            case 'Withdrawn': {
                const user = await this.identity(db, a.user ?? a.owner);
                const conns = await db.findBy('Connection', {
                    userId: user.id
                });
                // The chain owns one budget per wallet, shared by all its connections.
                const budget = await db.findOneBy('WalletBudget', {
                    wallet: user.walletAddress.toLowerCase()
                });
                const value = BigInt(budget?.amountWei || '0') + (event.eventName === 'Deposited' ? 1n : -1n) * BigInt(a.amount);
                await db.save('WalletBudget', {
                    wallet: user.walletAddress.toLowerCase(), amountWei: String(value)
                });
                for (const conn of conns) {
                    conn.rule.deposit = amount(value);
                    await db.save('Connection', conn);
                }
                break;
            }
            case 'Produced':
            case 'Consumed': {
                const production = event.eventName === 'Produced';
                const sourceId = String(production ? a.panelId : a.connId ?? a.connectionId);
                const reading = ({
                    id, kind: (production ? 'production' : 'consumption') as 'production' | 'consumption', sourceId, marketId, slot: new Date(Number(a.slot) * 15 * 60000).toISOString(), wh: safeNumber(a.wh), tx, blockNumber: String(event.blockNumber), shortfallWh: production ? 0 : safeNumber(a.shortfallWh), handled: false
                });
                await db.save('Reading', reading);
                const { shortfallWh: _s, handled: _h, ...dto } = reading;
                return envelope(production ? 'production' : 'consumption', dto);
            }
            case 'Bought': {
                const buyer = await this.identity(db, a.buyer), connId = String(a.connId ?? a.connectionId ?? 0);
                const trade = {
                    id, marketId, buyer, wh: safeNumber(a.wh), unitPrice: amount(a.unitPrice), total: amount(a.cost), isAuto: Boolean(a.isAuto), at, tx, connectionId: connId === '0' ? null : connId
                };
                await db.save('Trade', trade);
                if (trade.isAuto) {
                    const conns = await db.findBy('Connection', {
                        userId: buyer.id
                    });
                    const budget = await db.findOneBy('WalletBudget', {
                        wallet: buyer.walletAddress.toLowerCase()
                    });
                    const value = BigInt(budget?.amountWei || '0') - BigInt(a.cost);
                    await db.save('WalletBudget', {
                        wallet: buyer.walletAddress.toLowerCase(), amountWei: String(value)
                    });
                    for (const conn of conns) {
                        conn.rule.deposit = amount(value);
                        await db.save('Connection', conn);
                    }
                    const pending = await db.find('Reading', {
                        where: {
                            sourceId: connId, kind: 'consumption', handled: false
                        }, order: {
                            slot: 'ASC'
                        }
                    });
                    let remaining = trade.wh;
                    for (const reading of pending) {
                        const covered = Math.min(remaining, reading.shortfallWh);
                        reading.shortfallWh -= covered;
                        remaining -= covered;
                        reading.handled = reading.shortfallWh === 0;
                        await db.save('Reading', reading);
                    }
                }
                const { connectionId: _c, ...dto } = trade;
                return envelope('trade', dto);
            }
            case 'PriceChanged': {
                const snapshot = {
                    marketId, at, demoTime: this.demo?.running ? this.demo.snapshot().demoTime : null, supplyWh: safeNumber(a.supplyWh), price: amount(a.pricePerKwh)
                };
                await db.save('Snapshot', {
                    id, ...snapshot
                });
                await db.update('Market', {
                    id: marketId
                }, {
                    supplyWh: snapshot.supplyWh, currentPrice: snapshot.price, updatedAt: at
                });
                return envelope('priceChanged', snapshot);
            }
            case 'CertificateIssued': {
                const owner = await this.identity(db, a.owner), connectionId = String(a.connId ?? a.connectionId ?? 0);
                // ERC-1155 is fungible: no fabricated attribution to particular panels.
                const certificate = {
                    no: String(a.no), owner, marketId, connectionId: connectionId === '0' ? null : connectionId, wh: safeNumber(a.wh), issuedAt: at, tx, originReadings: []
                };
                await db.save('Certificate', certificate);
                return envelope('certificate', certificate);
            }
            case 'PoolDeposit': {
                const user = await this.identity(db, a.user);
                const poolShare = await this.shares.execute(user.id, a.user, marketId, event.blockNumber);
                return envelope('poolDeposit', {
                    userId: user.id, wh: safeNumber(a.wh), poolShare, tx
                });
            }
            // Shortfall duplicates Consumed.shortfallWh; automation reads outstandingShortfall from chain.
            case 'Shortfall':
            case 'MeterSet':
            case 'AutomationSet': return undefined;
            case 'Claimed': {
                const user = await this.identity(db, a.user);
                return envelope('claim', {
                    userId: user.id, amount: amount(a.amount), tx
                });
            }
        }
    }
}
