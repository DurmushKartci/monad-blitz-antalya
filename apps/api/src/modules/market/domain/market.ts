import type { MarketKind, PublicUser, UnitPrice } from '../../../../../../packages/shared/src/types';
export class Market {
    id!: string;
    chainId!: string;
    name!: string;
    kind!: MarketKind;
    manager!: PublicUser;
    refPrice!: UnitPrice;
    refSupplyWh!: number;
    floor!: UnitPrice;
    cap!: UnitPrice;
    supplyWh!: number;
    currentPrice!: UnitPrice;
    updatedAt!: string;
}
