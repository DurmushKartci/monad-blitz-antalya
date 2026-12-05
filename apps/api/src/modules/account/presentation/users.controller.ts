import { Controller, Get, Param, UseGuards } from '@nestjs/common';
import { CurrentUser } from '../../../shared/http/current-user.decorator';
import { JwtGuard } from '../../../shared/http/jwt.guard';
import type { User } from '../../identity/application/user-view';
import { GetUserAccount } from '../application/get-user-account.usecase.ts';
@Controller()
export class UsersController {
    constructor(private readonly getUserAccount: GetUserAccount) {
    }
    @Get('users/:id')
    @UseGuards(JwtGuard)
    get(
    @CurrentUser()
    user: User,
    @Param('id')
    id: string) {
        return this.getUserAccount.execute(id, user);
    }
}
