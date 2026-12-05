import { fail } from '../../../shared/kernel/errors';
import { IdentityRepository } from '../domain/identity.repository.port';
import { userDto } from '../domain/user-mapper';
export class GetMe {
    constructor(private readonly users: IdentityRepository) {
    }
    async execute(id: string) {
        const user = await this.users.get(id);
        if (!user)
            fail('UNAUTHORIZED', 'Oturum geçersiz.', 401);
        return {
            user: userDto(user)
        };
    }
}
