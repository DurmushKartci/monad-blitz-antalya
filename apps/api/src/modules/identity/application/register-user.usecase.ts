import { fail } from '../../../shared/kernel/errors';
import { GasFunder } from '../../wallet/application/gas-funder.port';
import type { WalletCreator as CreateWallet } from '../../wallet/application/wallet.port';
import { IdentityRepository } from '../domain/identity.repository.port';
import { PasswordHasher } from '../domain/password-hasher.port';
import { TokenIssuer } from '../domain/token-issuer.port';
import { userDto } from '../domain/user-mapper';
export class RegisterUser {
    constructor(private readonly users: IdentityRepository, private readonly passwords: PasswordHasher, private readonly tokens: TokenIssuer, private readonly wallets: CreateWallet, private readonly funder: GasFunder) {
    }
    async execute(input: {
        email: string;
        password: string;
        name: string;
    }) {
        const email = input.email.trim().toLowerCase();
        if (Buffer.byteLength(input.password, 'utf8') > 72)
            fail('PASSWORD_TOO_LONG', 'Şifre en fazla 72 bayt olmalı.');
        if (!input.name.trim())
            fail('INVALID_NAME', 'Ad boş olamaz.');
        if (await this.users.byEmail(email))
            fail('EMAIL_EXISTS', 'Bu e-posta zaten kayıtlı.', 409);
        const wallet = this.wallets.execute();
        const user = await this.users.save({
            email, name: input.name.trim(), passwordHash: await this.passwords.hash(input.password), wallet: wallet.address.toLowerCase(), encryptedKey: wallet.encryptedKey
        });
        return {
            accessToken: this.tokens.issue(user.id), tokenType: 'Bearer' as const, expiresIn: 3600, user: userDto(user), ...await this.funder.fund(wallet.address)
        };
    }
}
