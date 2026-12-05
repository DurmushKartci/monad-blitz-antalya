import type { ProjectionTables } from '../../../shared/kernel/projections';
type Reading = ProjectionTables['Reading'];
type Trade = ProjectionTables['Trade'];
type Certificate = ProjectionTables['Certificate'];
export const ACCOUNT_REPOSITORY = Symbol('AccountRepository');
export interface AccountRepository {
    readings(panels: string[], connections: string[]): Promise<Reading[]>;
    trades(userId: string): Promise<Trade[]>;
    certificates(userId: string): Promise<Certificate[]>;
}
