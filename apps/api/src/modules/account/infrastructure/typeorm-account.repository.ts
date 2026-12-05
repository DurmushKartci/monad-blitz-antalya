import { DataSource } from 'typeorm';
import { CertificateEntity, ReadingEntity, TradeEntity } from '../../../shared/persistence/entities';
import { AccountRepository } from '../domain/account.repository.port';
export class TypeOrmAccountRepository implements AccountRepository {
    constructor(private readonly db: DataSource) {
    }
    readings(panels: string[], connections: string[]) {
        return this.db.getRepository(ReadingEntity).createQueryBuilder('r').where('(r.kind = :production AND r.source_id IN (:...panels)) OR (r.kind = :consumption AND r.source_id IN (:...connections))', {
            production: 'production', consumption: 'consumption', panels: panels.concat(''), connections: connections.concat('')
        }).orderBy('r.slot', 'DESC').take(6000).getMany();
    }
    trades(id: string) {
        return this.db.getRepository(TradeEntity).createQueryBuilder('t').where("t.buyer ->> 'id' = :id", {
            id
        }).orderBy('t.at', 'DESC').take(3000).getMany();
    }
    certificates(id: string) {
        return this.db.getRepository(CertificateEntity).createQueryBuilder('c').where("c.owner ->> 'id' = :id", {
            id
        }).orderBy('c.issued_at', 'DESC').take(100).getMany();
    }
}
