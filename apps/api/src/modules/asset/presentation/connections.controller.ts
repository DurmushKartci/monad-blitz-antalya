import { Body, Controller, Param, Post, Put, UseGuards } from '@nestjs/common';
import { CurrentUser } from '../../../shared/http/current-user.decorator';
import { ConnectionDto, ConnectionRuleDto } from '../../../shared/http/dto';
import { JwtGuard } from '../../../shared/http/jwt.guard';
import type { User } from '../../identity/application/user-view';
import { RegisterConnection } from '../application/register-connection.usecase.ts';
import { SetBuyRule } from '../application/set-buy-rule.usecase.ts';
@Controller()
export class ConnectionsController {
    constructor(private readonly registerConnection: RegisterConnection, private readonly setBuyRule: SetBuyRule) {
    }
    @Post('connections')
    @UseGuards(JwtGuard)
    create(
    @CurrentUser()
    user: User,
    @Body()
    body: ConnectionDto) {
        return this.registerConnection.execute(user, body);
    }
    @Put('connections/:id/rule')
    @UseGuards(JwtGuard)
    rule(
    @CurrentUser()
    user: User,
    @Param('id')
    id: string,
    @Body()
    body: ConnectionRuleDto) {
        return this.setBuyRule.execute(user, id, body.rule);
    }
}
