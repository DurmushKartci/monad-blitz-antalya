import type { BuyRule, ConnectionKind } from '../../../../../../packages/shared/src/types';
export class Connection {
    id!: string;
    chainId!: string;
    userId!: string;
    marketId!: string;
    name!: string;
    kind!: ConnectionKind;
    approved!: boolean;
    rule!: BuyRule;
}
