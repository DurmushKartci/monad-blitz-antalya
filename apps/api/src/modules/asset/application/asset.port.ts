import type * as Api from '../../../../../../packages/shared/src/api';
import type { BuyRule, Connection, Panel, SellRule } from '../../../../../../packages/shared/src/types';
export interface SigningUser {
    id: string;
    wallet: string;
}
export const ASSET_READER = Symbol('AssetReaderPort');
export const SELL_RULE_SETTER = Symbol('SellRuleSetter');
export const BUY_RULE_SETTER = Symbol('BuyRuleSetter');
export interface AssetReaderPort {
    panels(filter?: Partial<Panel>): Promise<Panel[]>;
    connections(filter?: Partial<Connection>): Promise<Connection[]>;
    panel(id: string, user: {
        id: string;
    }): Promise<Panel>;
    connection(id: string, user: {
        id: string;
    }): Promise<Connection>;
}
export interface SellRuleSetter {
    execute(user: SigningUser, id: string, rule: SellRule): Promise<Api.PanelRuleResponse>;
}
export interface BuyRuleSetter {
    execute(user: SigningUser, id: string, rule: BuyRule): Promise<Api.ConnectionRuleResponse>;
}
