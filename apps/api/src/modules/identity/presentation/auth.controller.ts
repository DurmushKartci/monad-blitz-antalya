import { Body, Controller, Post, Req, HttpException } from '@nestjs/common';
import { LoginDto, RegisterDto } from '../../../shared/http/dto';
import { LoginUser } from '../application/login-user.usecase.ts';
import { RegisterDemoUser } from '../../onboarding/application/register-demo-user.usecase';
@Controller()
export class AuthController {
    private readonly attempts = new Map<string, { start: number; count: number }>();
    constructor(private readonly registerUser: RegisterDemoUser, private readonly loginUser: LoginUser) {
    }
    @Post('auth/register')
    register(
    @Body()
    body: RegisterDto, @Req() request: { ip?: string; socket: { remoteAddress?: string } }) {
        const ip = request.ip || request.socket.remoteAddress || 'unknown', now = Date.now();
        for (const [key, entry] of this.attempts) if (now - entry.start >= 60000) this.attempts.delete(key);
        const entry = this.attempts.get(ip) || { start: now, count: 0 };
        if (entry.count >= 5) throw new HttpException('Dakikada en fazla 5 kayıt.', 429);
        entry.count++; this.attempts.set(ip, entry);
        return this.registerUser.execute(body);
    }
    @Post('auth/login')
    login(
    @Body()
    body: LoginDto) {
        return this.loginUser.execute(body);
    }
}
