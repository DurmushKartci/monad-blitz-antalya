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
    async execute(onFailure: (name: string, error: unknown) => void = () => undefined) {
        const day = BigInt(Math.floor(this.clock.now().getTime() / 86400000));
        for (const connection of await this.assets.connections({
            approved: true
        })) {
            if (connection.rule.mode === 'off')
                continue;
            const user = await this.users.get(connection.userId);
            const market = await this.markets.get(connection.marketId);
            if (!user || !market)
                continue;
            try {
                const connId = BigInt(connection.chainId), marketId = BigInt(market.chainId);
                // Sequential reads keep the public RPC under its rate limit.
                const read = <T>(name: string, args: readonly unknown[]) => this.chain.read(name, args) as Promise<T>;
                const price = await read<bigint>('price', [marketId]);
                if (price === 0n || price > BigInt(connection.rule.maxPrice.wei))
                    continue;
                const shortfall = connection.rule.mode === 'consumption' ? await read<bigint>('outstandingShortfall', [connId]) : 0n;
                const bought = connection.rule.mode === 'daily_target' ? await read<bigint>('dailyBoughtWh', [connId, day]) : 0n;
                const need = connection.rule.mode === 'consumption' ? shortfall : BigInt(connection.rule.dailyTargetWh) - bought;
                if (need <= 0n)
                    continue;
                const pool = await read<readonly bigint[]>('pools', [marketId]);
                if (pool[0] === 0n)
                    continue;
                const deposit = await read<bigint>('deposits', [user.wallet as Address]), spent = await read<bigint>('dailySpent', [connId, day]);
                const quantity = autoBuyQuantity({
                    price, maxPrice: BigInt(connection.rule.maxPrice.wei), need, supply: pool[0], deposit, dailyBudget: BigInt(connection.rule.dailyBudget.wei), spent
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
