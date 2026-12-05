import { Body, Controller, Param, Post, Put, UseGuards } from '@nestjs/common';
import { CurrentUser } from '../../../shared/http/current-user.decorator';
import { PanelDto, PanelRuleDto } from '../../../shared/http/dto';
import { JwtGuard } from '../../../shared/http/jwt.guard';
import type { User } from '../../identity/application/user-view';
import { RegisterPanel } from '../application/register-panel.usecase.ts';
import { SetSellRule } from '../application/set-sell-rule.usecase.ts';
@Controller()
export class PanelsController {
    constructor(private readonly registerPanel: RegisterPanel, private readonly setSellRule: SetSellRule) {
    }
    @Post('panels')
    @UseGuards(JwtGuard)
    create(
    @CurrentUser()
    user: User,
    @Body()
    body: PanelDto) {
        return this.registerPanel.execute(user, body);
    }
    @Put('panels/:id/rule')
    @UseGuards(JwtGuard)
    rule(
    @CurrentUser()
    user: User,
    @Param('id')
    id: string,
    @Body()
    body: PanelRuleDto) {
        return this.setSellRule.execute(user, id, body.rule);
    }
}
