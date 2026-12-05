import type { ChainResult } from '../../../shared/chain/chain-gateway.port';
export interface SigningUser {
    id: string;
    wallet: string;
}
export const SYSTEM_WRITER = Symbol('SystemWriterPort');
export interface SystemWriterPort {
    readonly sent: number;
    readonly gasWei: bigint;
    send(role: 'METER' | 'AUTOMATION', name: string, args: readonly unknown[]): Promise<ChainResult>;
}
