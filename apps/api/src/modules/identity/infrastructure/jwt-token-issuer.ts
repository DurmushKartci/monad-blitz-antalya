import { JwtService } from '@nestjs/jwt';
import { TokenIssuer } from '../domain/token-issuer.port';
export class JwtTokenIssuer implements TokenIssuer {
    constructor(private readonly jwt: JwtService) {
    }
    issue(sub: string) {
        return this.jwt.sign({
            sub
        });
    }
    verify(token: string) {
        return this.jwt.verify<{
            sub: string;
        }>(token, {
            algorithms: ['HS256']
        });
    }
}
