import { Address, ChainGateway } from '../../../shared/chain/chain-gateway.port';
import { Clock } from '../../../shared/kernel/clock';
import type { AssetReaderPort as AssetReader } from '../../asset/application/asset.port';
import { UserDirectory } from '../../identity/application/user-directory.port';
import type { MarketReaderPort as MarketReader } from '../../market/application/market.port';
import type { SystemWriterPort as SystemWriter } from '../../simulator/application/simulator.port';
import { autoBuyQuantity } from '../domain/auto-buy-policy';
export class RunAutoBuy {
    constructor(private readonly chain: ChainGateway, private readonly clock: Clock, private readonly users: UserDirectory, private readonly assets: AssetReader, private readonly markets: MarketReader, private readonly writer: SystemWriter) {
    }
    async execute(onFailure: (name: string, error: unknown) => void = () => undefined, onlyMarketId?: string) {
        const block = await this.chain.getBlockNumber();
        const day = (await this.chain.getBlockTimestamp(block)) / 86400n;
        const active = new Set((await this.markets.list()).map(m => m.id));
        for (const connection of await this.assets.connections({
            approved: true
        })) {
            if (!active.has(connection.marketId) || (onlyMarketId !== undefined && connection.marketId !== onlyMarketId))
                continue;
            // Rebuilt projections can precede local identity records; their owner ID is the chain address.
            const user = /^0x[a-fA-F0-9]{40}$/.test(connection.userId)
                ? { wallet: connection.userId } : await this.users.get(connection.userId);
            const market = await this.markets.get(connection.marketId);
            if (!user || !market)
                continue;
            try {
                const connId = BigInt(connection.chainId), marketId = BigInt(market.chainId);
                // Sequential reads keep the public RPC under its rate limit.
                const read = <T>(name: string, args: readonly unknown[]) => this.chain.read(name, args) as Promise<T>;
                const [mode, maxPrice, dailyBudget, target] = await read<readonly bigint[]>('buyRules', [connId]);
                if (Number(mode) === 0) continue;
                const price = await read<bigint>('price', [marketId]);
                if (price === 0n || price > maxPrice)
                    continue;
                const shortfall = Number(mode) === 1 ? await read<bigint>('outstandingShortfall', [connId]) : 0n;
                const bought = Number(mode) === 2 ? await read<bigint>('dailyBoughtWh', [connId, day]) : 0n;
                const need = Number(mode) === 1 ? shortfall : target - bought;
                if (need <= 0n)
                    continue;
                const pool = await read<readonly bigint[]>('pools', [marketId]);
                if (pool[0] === 0n)
                    continue;
                const deposit = await read<bigint>('deposits', [user.wallet as Address]), spent = await read<bigint>('dailySpent', [connId, day]);
                const quantity = autoBuyQuantity({
                    price, maxPrice: maxPrice, need, supply: pool[0], deposit, dailyBudget: dailyBudget, spent
                });
                if (quantity <= 0n)
                    continue;
                await this.writer.send('AUTOMATION', 'autoBuy', [user.wallet, connId, quantity]);
            }
            catch (error) {
                onFailure('autoBuy', error);
            }
        }
    }
}
