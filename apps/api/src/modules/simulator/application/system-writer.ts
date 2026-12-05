import { ChainGateway } from '../../../shared/chain/chain-gateway.port';
import { Indexer } from '../../indexer/application/indexer.port';
export class SystemWriter {
    sent = 0;
    gasWei = 0n;
    hashes: string[] = [];
    constructor(private readonly chain: ChainGateway, private readonly indexer: Indexer) {
    }
    async send(role: 'METER' | 'AUTOMATION', name: string, args: readonly unknown[]) {
        const result = await this.chain.systemWrite(role, name, args);
        this.sent++;
        this.hashes.push(result.tx.hash);
        const gas = await this.chain.getTransactionGas(result.receipt.transactionHash).catch(() => result.receipt.gasUsed);
        this.gasWei += gas * result.receipt.effectiveGasPrice;
        await this.indexer.syncTo(result.receipt.blockNumber);
        return result;
    }
}
