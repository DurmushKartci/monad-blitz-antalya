import { Injectable } from '@nestjs/common';
import { readFileSync } from 'node:fs';
import { Abi, Address, EIP1193RequestFn, Transport, createPublicClient, createWalletClient, decodeEventLog, defineChain, Hex, http, fallback, isAddress, parseEther } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import type { MonAmount, TxRef } from '../../../../../packages/shared/src/types';
import { required } from '../config/app-config';
import { fail } from '../kernel/errors';
import { amount, txRef } from '../kernel/units';
import { sharedFile } from './abi';
import { ChainEvent, ChainGateway, ChainResult } from './chain-gateway.port';
import { chainFailure } from './contract-errors';
import { NonceManager } from './nonce-manager';
import { DemoControl } from '../kernel/demo-control';
import { SpendGuard } from './spend-guard';
@Injectable()
export class ViemChainGateway implements ChainGateway {
    readonly chain = defineChain({
        id: Number(process.env.CHAIN_ID || 10143), name: 'Monad Testnet', nativeCurrency: {
            name: 'MON', symbol: 'MON', decimals: 18
        }, rpcUrls: {
            default: {
                http: [process.env.RPC_URL || 'https://testnet-rpc.monad.xyz']
            }
        }
    });
    private nextRpcAt = 0;
    private readonly transport: Transport = (config) => {
        const transport = fallback([
            http(undefined, { timeout: 12000, retryCount: 0 }),
            http(process.env.RPC_FALLBACK_URL || 'https://monad-testnet.drpc.org', { timeout: 12000, retryCount: 1 })
        ], { rank: false, retryCount: 0 })(config);
        return { ...transport, request: (async (request: any) => {
            const at = Math.max(Date.now(), this.nextRpcAt);
            this.nextRpcAt = at + 400;
            await new Promise(resolve => setTimeout(resolve, Math.max(0, at - Date.now())));
            return transport.request(request);
        }) as EIP1193RequestFn };
    };
    readonly client = createPublicClient({
        chain: this.chain, transport: this.transport
    });
    readonly abi: Abi;
    readonly deployment: {
        address?: Address;
        deployBlock?: number | string;
        markets?: {
            id: string | number;
            name: string;
        }[];
    };
    readonly spending: SpendGuard;
    private readonly nonceManager = new NonceManager(this.client);
    constructor(spending: SpendGuard, private readonly demo?: DemoControl) {
        this.spending = spending;
        const file = sharedFile('GunesPayi.json'), deployment = sharedFile('deployment.json');
        // GPD3 ABI is the single source; no hand-written fallback.
        if (!file)
            throw new Error('packages/shared/abi/GunesPayi.json bulunamadı.');
        const json = JSON.parse(readFileSync(file, 'utf8'));
        this.abi = json.abi || json;
        this.deployment = deployment ? JSON.parse(readFileSync(deployment, 'utf8')) : {};
    }
    get address(): Address {
        const value = process.env.CONTRACT_ADDRESS || this.deployment.address;
        if (!value || !isAddress(value))
            return fail('CHAIN_NOT_CONFIGURED', 'Kontrat adresi yapılandırılmamış.', 503);
        return value;
    }
    get deployBlock(): bigint {
        const env = process.env.DEPLOY_BLOCK;
        return BigInt(env && env !== '0' ? env : this.deployment.deployBlock || 0);
    }
    async read(name: string, args: readonly unknown[] = [], blockNumber?: bigint): Promise<any> {
        return this.client.readContract({
            address: this.address, abi: this.abi, functionName: name, args, blockNumber
        });
    }
    decode(log: any): ChainEvent | undefined {
        if (log.address.toLowerCase() !== this.address.toLowerCase())
            return undefined;
        try {
            const event = decodeEventLog({
                abi: this.abi, topics: log.topics, data: log.data
            });
            if (!event.eventName)
                return undefined;
            return {
                eventName: event.eventName, args: event.args as Record<string, any>, transactionHash: log.transactionHash, blockNumber: log.blockNumber, logIndex: log.logIndex
            };
        }
        catch {
            return undefined;
        }
    }
    async write(key: Hex, functionName: string, args: readonly unknown[] = [], value = 0n): Promise<ChainResult> {
        const account = privateKeyToAccount(key);
        return this.nonceManager.sequential(account.address, async () => {
            try {
                if (['recordProduction', 'recordConsumption', 'autoBuy'].includes(functionName) && !this.demo?.running) return fail('DEMO_STOPPED', 'Demo kapalı.');
                await this.client.simulateContract({
                    address: this.address, abi: this.abi, functionName, args, account, value
                });
                const wallet = createWalletClient({
                    account, chain: this.chain, transport: this.transport
                });
                const gasPrice = await this.client.getGasPrice();
                const balance = await this.client.getBalance({ address: account.address });
                // Some RPC nodes start estimates at the block gas limit and reject funded
                // demo wallets. Bound the search by their actual fee-paying capacity.
                const affordableGas = balance > value ? (balance - value) / (gasPrice * 2n) : 0n;
                const gas = await this.client.estimateContractGas({
                    address: this.address, abi: this.abi, functionName, args, value, account, gasPrice, gas: affordableGas < 1000000n ? affordableGas : 1000000n
                });
                const maxFeePerGas = gasPrice * 2n;
                const reservation = await this.spending.authorize(gas, maxFeePerGas, value, functionName);
                let hash: Hex;
                try {
                    const nonce = await this.nonceManager.nonce(account.address);
                    if (['recordProduction', 'recordConsumption', 'autoBuy'].includes(functionName) && !this.demo?.running) return fail('DEMO_STOPPED', 'Demo kapalı.');
                    hash = await wallet.writeContract({
                        address: this.address, abi: this.abi, functionName, args, value, type: 'eip1559', gas, maxFeePerGas, maxPriorityFeePerGas: 0n, nonce
                    });
                }
                catch (error) {
                    this.nonceManager.resetNonce(account.address);
                    throw error;
                }
                const receipt = await this.client.waitForTransactionReceipt({
                    hash, timeout: 30000
                });
                await this.spending.settled(reservation, hash, functionName, gas, receipt.effectiveGasPrice, receipt.status === 'success' ? value : 0n);
                if (receipt.status !== 'success')
                    return fail('CHAIN_REVERTED', 'Zincir işlemi reddedildi.');
                return {
                    tx: txRef(hash), receipt, events: receipt.logs.map(log => this.decode(log)).filter((e): e is ChainEvent => !!e)
                };
            }
            catch (error) {
                // Only class/error names: RPC payloads may contain signed transactions.
                const causes: string[] = [];
                for (let e: any = error; e && causes.length < 6; e = e.cause) causes.push(`${e.data?.errorName || e.name || 'Unknown'}${typeof e.status === 'number' ? ` HTTP_${e.status}` : ''}${typeof e.code === 'number' ? ` code_${e.code}` : ''}`);
                console.warn(`Chain ${functionName}: ${causes.join(' > ')}`);
                return chainFailure(error);
            }
        });
    }
    systemWrite(role: 'METER' | 'AUTOMATION', name: string, args: readonly unknown[]) {
        if (!this.demo?.running) return Promise.reject(new Error('Demo kapalı.'));
        return this.write(required(`${role}_PRIVATE_KEY`) as Hex, name, args);
    }
    async fund(address: Address, valueWei?: bigint): Promise<{
        tx: TxRef;
        gasFunding: MonAmount;
        gasTopup: {
            status: 'success' | 'failed';
        };
    }> {
        try {
            if (process.env.GAS_TOPUP_ENABLED === 'false') return { tx: txRef(''), gasFunding: amount(0n), gasTopup: { status: 'failed' as const } };
            const account = privateKeyToAccount(required('FUNDER_PRIVATE_KEY') as Hex);
            return await this.nonceManager.sequential(account.address, async () => {
                const value = valueWei ?? parseEther(process.env.GAS_TOPUP_MON || '0.08');
                const wallet = createWalletClient({
                    account, chain: this.chain, transport: this.transport
                });
                const gas = await this.client.estimateGas({
                    account, to: address, value
                });
                const maxFeePerGas = (await this.client.getGasPrice()) * 2n;
                const reservation = await this.spending.authorize(gas, maxFeePerGas, value, 'gasFunding');
                let hash: Hex | undefined;
                for (let attempt = 0; !hash; attempt++) {
                    try {
                        hash = await wallet.sendTransaction({
                            to: address, value, gas, maxFeePerGas, maxPriorityFeePerGas: 0n, nonce: await this.nonceManager.nonce(account.address)
                        });
                    }
                    catch (error) {
                        this.nonceManager.resetNonce(account.address);
                        if (attempt >= 2)
                            throw error;
                        await new Promise(r => setTimeout(r, 1500));
                    }
                }
                const receipt = await this.client.waitForTransactionReceipt({
                    hash, timeout: 30000
                });
                await this.spending.settled(reservation, hash, 'gasFunding', gas, receipt.effectiveGasPrice, receipt.status === 'success' ? value : 0n);
                if (receipt.status !== 'success')
                    throw new Error('topup rejected');
                return {
                    tx: txRef(hash), gasFunding: amount(value), gasTopup: {
                        status: 'success' as const
                    }
                };
            });
        }
        catch (error) {
            process.stderr.write(`Gaz aktarımı başarısız (${(error as Error)?.name ?? 'hata'}).\n`);
            return {
                tx: txRef(''), gasFunding: amount(0n), gasTopup: {
                    status: 'failed'
                }
            };
        }
    }
    get chainId() {
        return this.chain.id;
    }
    getBlockNumber() {
        return this.client.getBlockNumber();
    }
    async getLogs(fromBlock: bigint, toBlock: bigint) {
        return (await this.client.getLogs({
            address: this.address, fromBlock, toBlock
        })).map(log => this.decode(log)).filter((event): event is ChainEvent => !!event);
    }
    async getBlockTimestamp(blockNumber: bigint) {
        return (await this.client.getBlock({
            blockNumber
        })).timestamp;
    }
    getGasPrice() {
        return this.client.getGasPrice();
    }
    getBalance(address: Address) {
        return this.client.getBalance({
            address
        });
    }
    async getTransactionGas(hash: Hex) {
        return (await this.client.getTransaction({
            hash
        })).gas;
    }
    meterAddress(): Address {
        return process.env.METER_ADDRESS as Address || (process.env.METER_PRIVATE_KEY ? privateKeyToAccount(process.env.METER_PRIVATE_KEY as Hex).address : '0x0000000000000000000000000000000000000000');
    }
    async marketFields(id: bigint, blockNumber?: bigint): Promise<Record<string, any>> {
        const result = await this.read('markets', [id], blockNumber);
        const abi = this.abi.find((item: any) => item.type === 'function' && item.name === 'markets') as any;
        const outputs = abi?.outputs || [];
        if (!Array.isArray(result))
            return result;
        if (outputs.length === 1 && outputs[0].components)
            return Object.fromEntries(outputs[0].components.map((field: any, i: number) => [field.name, result[i]]));
        return Object.fromEntries(outputs.map((field: any, i: number) => [field.name, result[i]]));
    }
}
