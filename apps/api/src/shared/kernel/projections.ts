import type { ServerEvent } from '../../../../../packages/shared/src/events';
import type { Certificate, Connection, Market, Panel, PoolSnapshot, Reading, Trade } from '../../../../../packages/shared/src/types';
export interface StoredUser {
    id: string;
    name: string;
    email: string;
    wallet: string;
    createdAt: Date;
    passwordHash: string;
    encryptedKey: string;
}
export interface ProjectionTables {
    User: StoredUser;
    Market: Market;
    Panel: Panel;
    Connection: Connection;
    Reading: Reading & {
        shortfallWh: number;
        handled: boolean;
    };
    Trade: Trade & {
        connectionId: string | null;
    };
    Snapshot: PoolSnapshot & {
        id: string;
    };
    Certificate: Certificate;
    IndexerState: {
        id: string;
        lastBlock: string;
    };
    Event: {
        id: string;
        blockNumber: string;
        logIndex: number;
        marketId: string;
        event: ServerEvent;
    };
    WalletBudget: {
        wallet: string;
        amountWei: string;
    };
}
