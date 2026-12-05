import type { Address, Funding } from '../../../shared/chain/chain-gateway.port';
export const GAS_FUNDER = Symbol('GasFunder');
export interface GasFunder {
    fund(address: Address, value?: bigint): Promise<Funding>;
}
