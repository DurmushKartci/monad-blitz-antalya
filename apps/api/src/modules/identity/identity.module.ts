import { Global, Module } from '@nestjs/common';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { DataSource } from 'typeorm';
import { required } from '../../shared/config/app-config';
import { GAS_FUNDER } from '../wallet/application/gas-funder.port.ts';
import { WALLET_CREATOR } from '../wallet/application/wallet.port';
import { GetMe } from './application/get-me.usecase.ts';
import { LoginUser } from './application/login-user.usecase.ts';
import { RegisterUser } from './application/register-user.usecase.ts';
import { USER_DIRECTORY } from './application/user-directory.port.ts';
import { IDENTITY_REPOSITORY } from './domain/identity.repository.port.ts';
import { PASSWORD_HASHER } from './domain/password-hasher.port.ts';
import { TOKEN_ISSUER } from './domain/token-issuer.port.ts';
import { BcryptPasswordHasher } from './infrastructure/bcrypt-password-hasher.ts';
import { JwtTokenIssuer } from './infrastructure/jwt-token-issuer.ts';
import { TypeOrmIdentityRepository } from './infrastructure/typeorm-identity.repository.ts';
import { AuthController } from './presentation/auth.controller.ts';
import { MeController } from './presentation/me.controller.ts';
@Global()
@Module({
    imports: [JwtModule.registerAsync({
            useFactory: () => ({
                secret: required('JWT_SECRET'), signOptions: {
                    expiresIn: 3600, algorithm: 'HS256' as const
                }
            })
        })], providers: [
        {
            provide: IDENTITY_REPOSITORY, useFactory: (p0: ConstructorParameters<typeof TypeOrmIdentityRepository>[0]) => new TypeOrmIdentityRepository(p0), inject: [DataSource]
        },
        {
            provide: PASSWORD_HASHER, useFactory: () => new BcryptPasswordHasher(), inject: []
        },
        {
            provide: TOKEN_ISSUER, useFactory: (p0: ConstructorParameters<typeof JwtTokenIssuer>[0]) => new JwtTokenIssuer(p0), inject: [JwtService]
        },
        {
            provide: RegisterUser, useFactory: (p0: ConstructorParameters<typeof RegisterUser>[0], p1: ConstructorParameters<typeof RegisterUser>[1], p2: ConstructorParameters<typeof RegisterUser>[2], p3: ConstructorParameters<typeof RegisterUser>[3], p4: ConstructorParameters<typeof RegisterUser>[4]) => new RegisterUser(p0, p1, p2, p3, p4), inject: [IDENTITY_REPOSITORY, PASSWORD_HASHER, TOKEN_ISSUER, WALLET_CREATOR, GAS_FUNDER]
        },
        {
            provide: LoginUser, useFactory: (p0: ConstructorParameters<typeof LoginUser>[0], p1: ConstructorParameters<typeof LoginUser>[1], p2: ConstructorParameters<typeof LoginUser>[2]) => new LoginUser(p0, p1, p2), inject: [IDENTITY_REPOSITORY, PASSWORD_HASHER, TOKEN_ISSUER]
        },
        {
            provide: GetMe, useFactory: (p0: ConstructorParameters<typeof GetMe>[0]) => new GetMe(p0), inject: [IDENTITY_REPOSITORY]
        },
        {
            provide: USER_DIRECTORY, useExisting: IDENTITY_REPOSITORY
        }
    ],
    controllers: [AuthController, MeController], exports: [RegisterUser, LoginUser, GetMe, USER_DIRECTORY, TOKEN_ISSUER]
})
export class IdentityModule {
}
