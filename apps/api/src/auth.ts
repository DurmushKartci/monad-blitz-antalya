import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { compare, hash } from 'bcrypt';
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts';
import { Address } from 'viem';
import { UserEntity } from './entities';
import { encryptKey } from './crypto';
import { ChainService } from './chain/chain.service';
import { fail } from './errors';
import type { LoginResponse, RegisterResponse } from '../../../packages/shared/src/api';
import type { User, PublicUser } from '../../../packages/shared/src/types';
export const publicUser = (user: UserEntity): PublicUser => ({ id: user.id, name: user.name, walletAddress: user.wallet });
export const userDto = (user: UserEntity): User => ({ ...publicUser(user), email: user.email, createdAt: user.createdAt.toISOString() });
@Injectable()
export class AuthService {
  constructor(@InjectRepository(UserEntity) private readonly users: Repository<UserEntity>, private readonly jwt: JwtService, private readonly chain: ChainService) {}
  loginResponse(user: UserEntity): LoginResponse {
    return { accessToken: this.jwt.sign({ sub: user.id }), tokenType: 'Bearer', expiresIn: 3600, user: userDto(user) };
  }
  async register(input: { email: string; password: string; name: string }): Promise<RegisterResponse & { gasTopup: { status: 'success' | 'failed' } }> {
    const email = input.email.trim().toLowerCase();
    if (Buffer.byteLength(input.password, 'utf8') > 72) fail('PASSWORD_TOO_LONG', 'Şifre en fazla 72 bayt olmalı.');
    if (!input.name.trim()) fail('INVALID_NAME', 'Ad boş olamaz.');
    if (await this.users.existsBy({ email })) fail('EMAIL_EXISTS', 'Bu e-posta zaten kayıtlı.', 409);
    const key = generatePrivateKey(), account = privateKeyToAccount(key);
    let user: UserEntity;
    try {
      user = await this.users.save(this.users.create({ name: input.name.trim(), email, passwordHash: await hash(input.password, 12), wallet: account.address.toLowerCase(), encryptedKey: encryptKey(key) }));
    } catch (error) {
      if ((error as { code?: string }).code === '23505') fail('EMAIL_EXISTS', 'Bu e-posta zaten kayıtlı.', 409);
      throw error;
    }
    const funding = await this.chain.fund(account.address as Address);
    return { ...this.loginResponse(user), ...funding };
  }
  async login(input: { email: string; password: string }): Promise<LoginResponse> {
    const user = await this.users.createQueryBuilder('user').addSelect('user.passwordHash').where('user.email = :email', { email: input.email.trim().toLowerCase() }).getOne();
    if (!user || !await compare(input.password, user.passwordHash)) fail('INVALID_CREDENTIALS', 'E-posta veya şifre yanlış.', 401);
    return this.loginResponse(user);
  }
  async user(id: string) {
    const user = await this.users.findOneBy({ id });
    if (!user) fail('UNAUTHORIZED', 'Oturum geçersiz.', 401);
    return user;
  }
}
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(private readonly jwt: JwtService, private readonly auth: AuthService) {}
  async canActivate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest();
    const value = request.headers.authorization;
    if (typeof value !== 'string' || !value.startsWith('Bearer ')) fail('UNAUTHORIZED', 'Oturum açmalısınız.', 401);
    let payload: { sub: string };
    try { payload = this.jwt.verify(value.slice(7), { algorithms: ['HS256'] }); }
    catch { return fail('UNAUTHORIZED', 'Oturum süresi dolmuş veya geçersiz.', 401); }
    if (typeof payload.sub !== 'string' || !/^[a-f\d-]{36}$/i.test(payload.sub)) fail('UNAUTHORIZED', 'Oturum geçersiz.', 401);
    request.user = await this.auth.user(payload.sub);
    return true;
  }
}
