import { DataSource } from 'typeorm';
import { CertificateRepository } from '../domain/certificate.repository.port';
import { CertificateEntity } from './certificate.orm-entity.ts';
export class TypeOrmCertificateRepository implements CertificateRepository {
    constructor(private readonly db: DataSource) {
    }
    get(no: string) {
        return this.db.getRepository(CertificateEntity).findOneBy({
            no
        });
    }
}
