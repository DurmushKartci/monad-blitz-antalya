export const TOKEN_ISSUER = Symbol('TokenIssuer');
export interface TokenIssuer {
    issue(userId: string): string;
    verify(token: string): {
        sub: string;
    };
}
