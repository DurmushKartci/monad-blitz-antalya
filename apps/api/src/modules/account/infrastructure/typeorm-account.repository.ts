import { amount } from '../../../shared/kernel/units';
import { DataSource } from 'typeorm';
import { CertificateEntity, ReadingEntity, TradeEntity } from '../../../shared/persistence/entities';
import { AccountRepository } from '../domain/account.repository.port';
export class TypeOrmAccountRepository implements AccountRepository {
    constructor(private readonly db: DataSource) {
    }
    readings(panels: string[], connections: string[]) {
        return this.db.getRepository(ReadingEntity).createQueryBuilder('r').where('((r.kind = :production AND r.source_id IN (:...panels)) OR (r.kind = :consumption AND r.source_id IN (:...connections)))', {
            production: 'production', consumption: 'consumption', panels: panels.concat(''), connections: connections.concat('')
        }).andWhere(`r.slot IN (SELECT DISTINCT slot FROM readings WHERE (kind='production' AND source_id = ANY(:panels)) OR (kind='consumption' AND source_id = ANY(:connections)) ORDER BY slot DESC LIMIT 96)`).orderBy('r.slot', 'DESC').getMany();
    }
    trades(id: string) {
        return this.db.getRepository(TradeEntity).createQueryBuilder('t').where("t.buyer ->> 'id' = :id", {
            id
        }).orderBy('t.at', 'DESC').take(50).getMany();
    }
    certificates(id: string) {
        return this.db.getRepository(CertificateEntity).createQueryBuilder('c').where("c.owner ->> 'id' = :id", {
            id
        }).orderBy('c.issued_at', 'DESC').take(30).getMany();
    }
    async dailySummaries(id: string, panels: string[], connections: string[]) {
        const rows = await this.db.query(`
            WITH r AS (
              SELECT left(slot,10) AS day,
                sum(wh) FILTER (WHERE kind='production') AS production,
                sum(wh) FILTER (WHERE kind='consumption') AS consumption, bool_or(simulated_history) AS simulated_readings
              FROM readings WHERE (kind='production' AND source_id=ANY($2))
                 OR (kind='consumption' AND source_id=ANY($3)) GROUP BY 1
            ), t AS (
              SELECT left(at,10) AS day, sum(wh) AS bought,
                sum((total->>'wei')::numeric) / NULLIF(sum(wh),0) * 1000 AS price, bool_or(simulated_history) AS simulated_trades
              FROM trades WHERE buyer->>'id'=$1 GROUP BY 1
            ), c AS (
              SELECT left(issued_at,10) AS day, count(*) AS certificates, bool_or(simulated_history) AS simulated_certificates
              FROM certificates WHERE owner->>'id'=$1 GROUP BY 1
            ) SELECT day, production, consumption, bought, price, certificates,
              (coalesce(simulated_readings,false) OR coalesce(simulated_trades,false) OR coalesce(simulated_certificates,false)) AS simulated
            FROM r FULL JOIN t USING(day) FULL JOIN c USING(day)
            ORDER BY day DESC LIMIT 30`, [id, panels, connections]);
        return rows.map((r: any) => ({ date: r.day, simulated: r.simulated, productionKwh: Number(r.production || 0)/1000,
            consumptionKwh: Number(r.consumption || 0)/1000, boughtKwh: Number(r.bought || 0)/1000,
            averagePrice: amount(BigInt(Math.round(Number(r.price || 0)))), certificateCount: Number(r.certificates || 0) }));
    }

}
