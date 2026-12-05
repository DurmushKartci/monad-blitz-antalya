import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { timingSafeEqual } from 'node:crypto';
@Injectable()
export class AdminTokenGuard implements CanActivate {
    canActivate(context: ExecutionContext): boolean {
        const expected = process.env.ADMIN_TOKEN;
        const supplied = context.switchToHttp().getRequest().headers['x-admin-token'];
        if (!expected || typeof supplied !== 'string' || Buffer.byteLength(supplied) !== Buffer.byteLength(expected)
            || !timingSafeEqual(Buffer.from(supplied), Buffer.from(expected))) throw new UnauthorizedException('Yönetici yetkisi gerekli.');
        return true;
    }
}
