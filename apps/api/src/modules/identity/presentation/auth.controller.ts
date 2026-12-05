import { Body, Controller, Post } from '@nestjs/common';
import { LoginDto } from '../../../shared/http/dto';
import { LoginUser } from '../application/login-user.usecase';
@Controller()
export class AuthController {
    constructor(private readonly loginUser: LoginUser) {}
    @Post('auth/login')
    login(
    @Body()
    body: LoginDto) {
        return this.loginUser.execute(body);
    }
}
