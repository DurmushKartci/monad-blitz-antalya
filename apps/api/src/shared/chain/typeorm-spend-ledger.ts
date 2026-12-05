import { DataSource } from 'typeorm';
import { randomUUID } from 'node:crypto';
import { fail } from '../kernel/errors';
import { SpendLedger } from '../kernel/spend-ledger.port';
import { SpendLedgerEntity } from './spend-ledger.orm-entity';
/** Pending reservations survive restart; unknown receipts remain conservatively charged. */
export class TypeOrmSpendLedger implements SpendLedger {
    constructor(private readonly db: DataSource) {}
    async reserve(wei: bigint, category: string, hourlyLimit: bigint): Promise<string> {
        return this.db.transaction(async manager => {
            await manager.query('SELECT pg_advisory_xact_lock(716052)');
            const [row] = await manager.query("SELECT COALESCE(SUM(wei),0)::text AS wei FROM spend_ledger WHERE at > now() - interval '1 hour'");
            if (wei < 0n || BigInt(row.wei) + wei > hourlyLimit) fail('SPEND_LIMIT', 'Saatlik testnet harcama sınırına ulaşıldı.');
            const id = randomUUID();
            await manager.getRepository(SpendLedgerEntity).insert({ id, at: new Date(), category: `reserved:${category}`, wei: String(wei), hash: null });
            return id;
        });
    }
    async confirm(id: string, wei: bigint, category: string, hash: string) {
        await this.db.getRepository(SpendLedgerEntity).update({ id }, { wei: String(wei), category, hash });
    }
    async summary() {
        const [row] = await this.db.query(`SELECT COALESCE(SUM(wei) FILTER (WHERE at > now() - interval '1 hour'),0)::text AS "lastHourWei", COALESCE(SUM(wei),0)::text AS "totalWei" FROM spend_ledger`);
        return row as { lastHourWei: string; totalWei: string };
    }
}
