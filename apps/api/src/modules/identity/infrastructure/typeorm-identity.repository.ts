import { DataSource, In } from 'typeorm';
import { fail } from '../../../shared/kernel/errors';
import { IdentityRepository } from '../domain/identity.repository.port';
import { UserEntity } from './user.orm-entity.ts';
export class TypeOrmIdentityRepository implements IdentityRepository {
    constructor(private readonly db: DataSource) {
    }
    get(id: string, secrets = false) {
        const query = this.db.getRepository(UserEntity).createQueryBuilder('u').where('u.id = :id', {
            id
        });
        if (secrets)
            query.addSelect('u.encryptedKey');
        return query.getOne();
    }
    byEmail(email: string, password = false) {
        const query = this.db.getRepository(UserEntity).createQueryBuilder('u').where('u.email = :email', {
            email
        });
        if (password)
            query.addSelect('u.passwordHash');
        return query.getOne();
    }
    async save(input: Partial<UserEntity>) {
        try {
            return await this.db.getRepository(UserEntity).save(this.db.getRepository(UserEntity).create(input));
        }
        catch (error) {
            if ((error as {
                code?: string;
            }).code === '23505')
                fail('EMAIL_EXISTS', 'Bu e-posta zaten kayıtlı.', 409);
            throw error;
        }
    }
    async demoIds(emails: string[]) {
        return (await this.db.getRepository(UserEntity).findBy({
            email: In(emails)
        })).map(u => u.id);
    }
}
