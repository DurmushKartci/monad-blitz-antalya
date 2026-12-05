import { Body, Controller, Get, Headers, Param, Post, Put, Query, Req, Sse, UseGuards } from '@nestjs/common';
import { Request } from 'express';
import { ApiService } from './api.service';
import { AuthGuard, AuthService, userDto } from './auth';
import { ProjectionService } from './projection';
import { UserEntity } from './entities';
import { BuyDto, ConnectionDto, ConnectionRuleDto, FundsDto, LoginDto, MarketIdDto, PanelDto, PanelRuleDto, RegisterDto, RetireDto, SellDto } from './dto';
type AuthRequest = Request & { user: UserEntity };
@Controller()
export class ApiController {
  constructor(private readonly api: ApiService, private readonly auth: AuthService, private readonly projection: ProjectionService) {}
  @Post('auth/register') register(@Body() body: RegisterDto) { return this.auth.register(body); }
  @Post('auth/login') login(@Body() body: LoginDto) { return this.auth.login(body); }
  @Get('me') @UseGuards(AuthGuard) me(@Req() req: AuthRequest) { return { user: userDto(req.user) }; }
  @Get('markets') markets() { return this.api.markets(); }
  @Get('markets/:id') market(@Param('id') id: string) { return this.api.market(id); }
  @Get('markets/:id/price-history') history(@Param('id') id: string, @Query('range') range?: string) { return this.api.history(id, range); }
  @Get('users/:id') @UseGuards(AuthGuard) user(@Param('id') id: string, @Req() req: AuthRequest) { return this.api.user(id, req.user); }
  @Get('certificates/:no') certificate(@Param('no') no: string) { return this.api.certificate(no); }
  @Sse('events') events(@Query('marketId') marketId?: string, @Headers('last-event-id') header?: string, @Query('lastEventId') query?: string) { return this.projection.events(marketId, header || query); }
  @Post('panels') @UseGuards(AuthGuard) panel(@Req() req: AuthRequest, @Body() body: PanelDto) { return this.api.createPanel(req.user, body); }
  @Post('connections') @UseGuards(AuthGuard) connection(@Req() req: AuthRequest, @Body() body: ConnectionDto) { return this.api.createConnection(req.user, body); }
  @Put('panels/:id/rule') @UseGuards(AuthGuard) panelRule(@Req() req: AuthRequest, @Param('id') id: string, @Body() body: PanelRuleDto) { return this.api.panelRule(req.user, id, body.rule); }
  @Put('connections/:id/rule') @UseGuards(AuthGuard) connectionRule(@Req() req: AuthRequest, @Param('id') id: string, @Body() body: ConnectionRuleDto) { return this.api.connectionRule(req.user, id, body.rule); }
  @Post('buy') @UseGuards(AuthGuard) buy(@Req() req: AuthRequest, @Body() body: BuyDto) { return this.api.buy(req.user, body); }
  @Post('sell') @UseGuards(AuthGuard) sell(@Req() req: AuthRequest, @Body() body: SellDto) { return this.api.sell(req.user, body); }
  @Post('claim') @UseGuards(AuthGuard) claim(@Req() req: AuthRequest, @Body() body: MarketIdDto) { return this.api.claim(req.user, body); }
  @Post('deposit') @UseGuards(AuthGuard) deposit(@Req() req: AuthRequest, @Body() body: FundsDto) { return this.api.funds(req.user, body); }
  @Post('withdraw') @UseGuards(AuthGuard) withdraw(@Req() req: AuthRequest, @Body() body: FundsDto) { return this.api.funds(req.user, body, true); }
  @Post('retire') @UseGuards(AuthGuard) retire(@Req() req: AuthRequest, @Body() body: RetireDto) { return this.api.retire(req.user, body); }
}
