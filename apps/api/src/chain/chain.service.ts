import { Injectable } from '@nestjs/common';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Abi, Address, createPublicClient, createWalletClient, decodeEventLog, defineChain, formatEther, Hex, http, isAddress, parseEther, TransactionReceipt } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import { fallbackAbi } from './abi.fallback';
import { required } from '../config';
import { chainFailure, fail } from '../errors';
import type { MonAmount, TxRef } from '../../../../packages/shared/src/types';
export const amount = (wei: bigint | string): MonAmount => ({ wei: String(wei), mon: Number(formatEther(BigInt(wei))) });
export const txRef = (hash: string): TxRef => ({ hash, explorerUrl: hash ? `https://testnet.monadvision.com/tx/${hash}` : '' });
export type ChainEvent = { eventName: string; args: Record<string, any>; transactionHash: Hex; blockNumber: bigint; logIndex: number };
export interface ChainResult { tx: TxRef; receipt: TransactionReceipt; events: ChainEvent[] }
export function sharedFile(name: string): string | undefined {
  return [resolve(__dirname, '../../../../packages/shared/abi', name), resolve(process.cwd(), 'packages/shared/abi', name), resolve(process.cwd(), '../../packages/shared/abi', name)]
    .find(path => existsSync(path));
}
@Injectable()
export class ChainService {
  readonly chain = defineChain({ id: Number(process.env.CHAIN_ID || 10143), name: 'Monad Testnet', nativeCurrency: { name: 'MON', symbol: 'MON', decimals: 18 }, rpcUrls: { default: { http: [process.env.RPC_URL || 'https://testnet-rpc.monad.xyz'] } } });
  readonly client = createPublicClient({ chain: this.chain, transport: http(undefined, { timeout: 12000, retryCount: 1 }) });
  readonly abi: Abi;
  readonly deployment: { address?: Address; deployBlock?: number | string; markets?: { id: string | number; name: string }[] };
  private queues = new Map<string, Promise<unknown>>();
  constructor() {
    const file = sharedFile('GunesPayi.json'), deployment = sharedFile('deployment.json');
    const json = file ? JSON.parse(readFileSync(file, 'utf8')) : undefined;
    this.abi = json?.abi || json || fallbackAbi;
    this.deployment = deployment ? JSON.parse(readFileSync(deployment, 'utf8')) : {};
  }
  get address(): Address {
    const value = process.env.CONTRACT_ADDRESS || this.deployment.address;
    if (!value || !isAddress(value)) return fail('CHAIN_NOT_CONFIGURED', 'Kontrat adresi yapılandırılmamış.', 503);
    return value;
  }
  get deployBlock(): bigint { return BigInt(process.env.DEPLOY_BLOCK || this.deployment.deployBlock || 0); }
  private async sequential<T>(address: string, action: () => Promise<T>): Promise<T> {
    const previous = this.queues.get(address) || Promise.resolve();
    const next = previous.catch(() => undefined).then(action);
    this.queues.set(address, next);
    try { return await next; } finally { if (this.queues.get(address) === next) this.queues.delete(address); }
  }
  async read(name: string, args: readonly unknown[] = [], blockNumber?: bigint): Promise<any> {
    return this.client.readContract({ address: this.address, abi: this.abi, functionName: name, args, blockNumber });
  }
  decode(log: any): ChainEvent | undefined {
    if (log.address.toLowerCase() !== this.address.toLowerCase()) return undefined;
    try {
      const event = decodeEventLog({ abi: this.abi, topics: log.topics, data: log.data });
      if (!event.eventName) return undefined;
      return { eventName: event.eventName, args: event.args as Record<string, any>, transactionHash: log.transactionHash, blockNumber: log.blockNumber, logIndex: log.logIndex };
    } catch { return undefined; }
  }
  async write(key: Hex, functionName: string, args: readonly unknown[] = [], value = 0n): Promise<ChainResult> {
    const account = privateKeyToAccount(key);
    return this.sequential(account.address, async () => {
      try {
        const request = await this.client.simulateContract({ address: this.address, abi: this.abi, functionName, args, account, value });
        const wallet = createWalletClient({ account, chain: this.chain, transport: http() });
        const hash = await wallet.writeContract(request.request);
        const receipt = await this.client.waitForTransactionReceipt({ hash, timeout: 30000 });
        if (receipt.status !== 'success') return fail('CHAIN_REVERTED', 'Zincir işlemi reddedildi.');
        return { tx: txRef(hash), receipt, events: receipt.logs.map(log => this.decode(log)).filter((e): e is ChainEvent => !!e) };
      } catch (error) { return chainFailure(error); }
    });
  }
  systemWrite(role: 'METER' | 'AUTOMATION', name: string, args: readonly unknown[]) {
    return this.write(required(`${role}_PRIVATE_KEY`) as Hex, name, args);
  }
  async fund(address: Address): Promise<{ tx: TxRef; gasFunding: MonAmount; gasTopup: { status: 'success' | 'failed' } }> {
    try {
      const account = privateKeyToAccount(required('FUNDER_PRIVATE_KEY') as Hex);
      return await this.sequential(account.address, async () => {
        const value = parseEther(process.env.GAS_TOPUP_MON || '0.05');
        const wallet = createWalletClient({ account, chain: this.chain, transport: http() });
        const hash = await wallet.sendTransaction({ to: address, value });
        const receipt = await this.client.waitForTransactionReceipt({ hash, timeout: 30000 });
        if (receipt.status !== 'success') throw new Error('topup rejected');
        return { tx: txRef(hash), gasFunding: amount(value), gasTopup: { status: 'success' as const } };
      });
    } catch { return { tx: txRef(''), gasFunding: amount(0n), gasTopup: { status: 'failed' } }; }
  }
}
