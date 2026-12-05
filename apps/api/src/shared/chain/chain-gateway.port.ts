import type { MonAmount, TxRef } from '../../../../../packages/shared/src/types';
export type Hex = `0x${string}`;
export type Address = Hex;
export interface ChainEvent {
    eventName: string;
    args: Record<string, any>;
    transactionHash: Hex;
    blockNumber: bigint;
    logIndex: number;
}
export interface ChainResult {
    tx: TxRef;
    receipt: {
        blockNumber: bigint;
        transactionHash: Hex;
        gasUsed: bigint;
        effectiveGasPrice: bigint;
    };
    events: ChainEvent[];
}
export type Funding = {
    tx: TxRef;
    gasFunding: MonAmount;
    gasTopup: {
        status: 'success' | 'failed';
    };
};
export const CHAIN_GATEWAY = Symbol('ChainGateway');
export interface ChainGateway {
    readonly chainId: number;
    readonly address: Address;
    readonly deployBlock: bigint;
    read(name: string, args?: readonly unknown[], blockNumber?: bigint): Promise<any>;
    write(key: Hex, name: string, args?: readonly unknown[], value?: bigint): Promise<ChainResult>;
    systemWrite(role: 'METER' | 'AUTOMATION', name: string, args: readonly unknown[]): Promise<ChainResult>;
    fund(address: Address, valueWei?: bigint): Promise<Funding>;
    getBlockNumber(): Promise<bigint>;
    getLogs(fromBlock: bigint, toBlock: bigint): Promise<ChainEvent[]>;
    getBlockTimestamp(blockNumber: bigint): Promise<bigint>;
    getGasPrice(): Promise<bigint>;
    getBalance(address: Address): Promise<bigint>;
    getTransactionGas(hash: Hex): Promise<bigint>;
    marketFields(id: bigint, blockNumber?: bigint): Promise<Record<string, any>>;
    meterAddress(): Address;
}
