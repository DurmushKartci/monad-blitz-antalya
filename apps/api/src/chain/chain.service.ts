import { Injectable } from '@nestjs/common';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Abi, Address, createPublicClient, createWalletClient, decodeEventLog, defineChain, formatEther, Hex, http, isAddress, parseEther, TransactionReceipt } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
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
  // Local nonces: load-balanced Monad RPC nodes can lag on the pending count right after a receipt.
  private nonces = new Map<string, number>();
  private async nonce(address: Address): Promise<number> {
    const chain = await this.client.getTransactionCount({ address, blockTag: 'pending' });
    const next = Math.max(chain, this.nonces.get(address) ?? 0);
    this.nonces.set(address, next + 1);
    return next;
  }
  private resetNonce(address: Address) { this.nonces.delete(address); }
  constructor() {
    const file = sharedFile('GunesPayi.json'), deployment = sharedFile('deployment.json');
    // GPD3 ABI is the single source; no hand-written fallback.
    if (!file) throw new Error('packages/shared/abi/GunesPayi.json bulunamadı.');
    const json = JSON.parse(readFileSync(file, 'utf8'));
    this.abi = json.abi || json;
    this.deployment = deployment ? JSON.parse(readFileSync(deployment, 'utf8')) : {};
  }
  get address(): Address {
    const value = process.env.CONTRACT_ADDRESS || this.deployment.address;
    if (!value || !isAddress(value)) return fail('CHAIN_NOT_CONFIGURED', 'Kontrat adresi yapılandırılmamış.', 503);
    return value;
  }
  get deployBlock(): bigint {
    const env = process.env.DEPLOY_BLOCK;
    return BigInt(env && env !== '0' ? env : this.deployment.deployBlock || 0);
  }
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
        let hash: Hex;
        try { hash = await wallet.writeContract({ ...request.request, nonce: await this.nonce(account.address) }); }
        catch (error) { this.resetNonce(account.address); throw error; }
        const receipt = await this.client.waitForTransactionReceipt({ hash, timeout: 30000 });
        if (receipt.status !== 'success') return fail('CHAIN_REVERTED', 'Zincir işlemi reddedildi.');
        return { tx: txRef(hash), receipt, events: receipt.logs.map(log => this.decode(log)).filter((e): e is ChainEvent => !!e) };
      } catch (error) { return chainFailure(error); }
    });
  }
  systemWrite(role: 'METER' | 'AUTOMATION', name: string, args: readonly unknown[]) {
    return this.write(required(`${role}_PRIVATE_KEY`) as Hex, name, args);
  }
  async fund(address: Address, valueWei?: bigint): Promise<{ tx: TxRef; gasFunding: MonAmount; gasTopup: { status: 'success' | 'failed' } }> {
    try {
      const account = privateKeyToAccount(required('FUNDER_PRIVATE_KEY') as Hex);
      return await this.sequential(account.address, async () => {
        const value = valueWei ?? parseEther(process.env.GAS_TOPUP_MON || '0.05');
        const wallet = createWalletClient({ account, chain: this.chain, transport: http() });
        let hash: Hex | undefined;
        for (let attempt = 0; !hash; attempt++) {
          try { hash = await wallet.sendTransaction({ to: address, value, nonce: await this.nonce(account.address) }); }
          catch (error) { this.resetNonce(account.address); if (attempt >= 2) throw error; await new Promise(r => setTimeout(r, 1500)); }
        }
        const receipt = await this.client.waitForTransactionReceipt({ hash, timeout: 30000 });
        if (receipt.status !== 'success') throw new Error('topup rejected');
        return { tx: txRef(hash), gasFunding: amount(value), gasTopup: { status: 'success' as const } };
      });
    } catch (error) {
      process.stderr.write(`Gaz aktarımı başarısız (${(error as Error)?.name ?? 'hata'}).\n`);
      return { tx: txRef(''), gasFunding: amount(0n), gasTopup: { status: 'failed' } };
    }
  }
}
