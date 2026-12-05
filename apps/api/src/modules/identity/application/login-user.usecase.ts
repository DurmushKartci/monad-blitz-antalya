import { fail } from '../../../shared/kernel/errors';
import { IdentityRepository } from '../domain/identity.repository.port';
import { PasswordHasher } from '../domain/password-hasher.port';
import { TokenIssuer } from '../domain/token-issuer.port';
import { userDto } from '../domain/user-mapper';
export class LoginUser {
    constructor(private readonly users: IdentityRepository, private readonly passwords: PasswordHasher, private readonly tokens: TokenIssuer) {
    }
    async execute(input: {
        email: string;
        password: string;
    }) {
        const user = await this.users.byEmail(input.email.trim().toLowerCase(), true);
        if (!user || !await this.passwords.compare(input.password, user.passwordHash))
            fail('INVALID_CREDENTIALS', 'E-posta veya şifre yanlış.', 401);
        return {
            accessToken: this.tokens.issue(user.id), tokenType: 'Bearer' as const, expiresIn: 3600, user: userDto(user)
        };
    }
}
