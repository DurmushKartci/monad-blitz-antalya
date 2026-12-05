import { Address, ChainGateway } from '../../../shared/chain/chain-gateway.port';
import { GasFunder } from '../../../shared/kernel/gas-funder.port';
export class ChainGasFunder implements GasFunder {
    constructor(private readonly chain: ChainGateway) {
    }
    fund(address: Address, value?: bigint) {
        return value === undefined ? this.chain.fund(address) : this.chain.fund(address, value);
    }
}
