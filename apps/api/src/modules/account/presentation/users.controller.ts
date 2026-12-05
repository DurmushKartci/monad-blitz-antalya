import { Controller, Get, Param, UseGuards } from '@nestjs/common';
import { CurrentUser } from '../../../shared/http/current-user.decorator';
import { JwtGuard } from '../../../shared/http/jwt.guard';
import type { User } from '../../identity/application/user-view';
import { RegisterDemoUser } from '../../onboarding/application/register-demo-user.usecase';
import { GetUserAccount } from '../application/get-user-account.usecase.ts';
@Controller()
export class UsersController {
    constructor(private readonly getUserAccount: GetUserAccount, private readonly onboarding: RegisterDemoUser) {
    }
    @Get('users/:id')
    @UseGuards(JwtGuard)
    async get(
    @CurrentUser()
    user: User,
    @Param('id')
    id: string) {
        return { ...await this.getUserAccount.execute(id, user), onboarding: this.onboarding.status(id) };
    }
}
