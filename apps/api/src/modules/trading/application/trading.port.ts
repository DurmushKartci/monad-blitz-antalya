import type * as Api from '../../../../../../packages/shared/src/api';
import type { MarketBalance, PoolShare, Trade } from '../../../../../../packages/shared/src/types';
import type { Address } from '../../../shared/chain/chain-gateway.port';
export interface SigningUser {
    id: string;
    wallet: string;
}
export const BALANCE_READER = Symbol('BalanceReader');
export const POOL_SHARE_READER = Symbol('PoolShareReader');
export const TRADE_READER = Symbol('TradeReaderPort');
export const BUDGET_DEPOSITOR = Symbol('BudgetDepositor');
export interface BalanceReader {
    execute(user: SigningUser, market: {
        id: string;
        chainId: string;
    }): Promise<MarketBalance>;
}
export interface PoolShareReader {
    execute(userId: string, wallet: Address, marketId: string, block?: bigint): Promise<PoolShare>;
}
export interface TradeReaderPort {
    recent(marketId: string): Promise<(Trade & {
        connectionId: string | null;
    })[]>;
}
export interface BudgetDepositor {
    execute(user: SigningUser, input: Api.DepositRequest, withdraw?: boolean): Promise<Api.DepositResponse>;
}
