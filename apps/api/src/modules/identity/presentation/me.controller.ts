import { Controller, Get, UseGuards } from '@nestjs/common';
import { CurrentUser } from '../../../shared/http/current-user.decorator';
import { JwtGuard } from '../../../shared/http/jwt.guard';
import type { User } from '../../identity/application/user-view';
import { GetMe } from '../application/get-me.usecase.ts';
@Controller()
export class MeController {
    constructor(private readonly getMe: GetMe) {
    }
    @Get('me')
    @UseGuards(JwtGuard)
    me(
    @CurrentUser()
    user: User) {
        return this.getMe.execute(user.id);
    }
}
