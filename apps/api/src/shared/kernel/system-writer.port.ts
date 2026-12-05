import type { ChainResult } from '../chain/chain-gateway.port';
export const SYSTEM_WRITER = Symbol('SystemWriterPort');
export interface SystemWriterPort {
    readonly sent: number;
    readonly gasWei: bigint;
    send(role: 'METER' | 'AUTOMATION', name: string, args: readonly unknown[]): Promise<ChainResult>;
}
