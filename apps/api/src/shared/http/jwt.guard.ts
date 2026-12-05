import { CanActivate, ExecutionContext, Inject, Injectable } from '@nestjs/common';
import { TOKEN_ISSUER, TokenIssuer } from '../../modules/identity/application/token-verifier.port';
import { USER_DIRECTORY, UserDirectory } from '../../modules/identity/application/user-directory.port';
import { fail } from '../kernel/errors';
@Injectable()
export class JwtGuard implements CanActivate {
    constructor(
    @Inject(TOKEN_ISSUER)
    private readonly tokens: TokenIssuer,
    @Inject(USER_DIRECTORY)
    private readonly users: UserDirectory) {
    }
    async canActivate(context: ExecutionContext) {
        const req = context.switchToHttp().getRequest();
        const value = req.headers.authorization;
        if (typeof value !== 'string' || !value.startsWith('Bearer '))
            fail('UNAUTHORIZED', 'Oturum açmalısınız.', 401);
        let payload: {
            sub: string;
        };
        try {
            payload = this.tokens.verify(value.slice(7));
        }
        catch {
            return fail('UNAUTHORIZED', 'Oturum süresi dolmuş veya geçersiz.', 401);
        }
        if (typeof payload.sub !== 'string' || !/^[a-f\d-]{36}$/i.test(payload.sub))
            fail('UNAUTHORIZED', 'Oturum geçersiz.', 401);
        req.user = await this.users.get(payload.sub);
        if (!req.user)
            fail('UNAUTHORIZED', 'Oturum geçersiz.', 401);
        return true;
    }
}
