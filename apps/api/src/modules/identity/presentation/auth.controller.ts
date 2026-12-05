import { Body, Controller, Post } from '@nestjs/common';
import { LoginDto, RegisterDto } from '../../../shared/http/dto';
import { LoginUser } from '../application/login-user.usecase.ts';
import { RegisterUser } from '../application/register-user.usecase.ts';
@Controller()
export class AuthController {
    constructor(private readonly registerUser: RegisterUser, private readonly loginUser: LoginUser) {
    }
    @Post('auth/register')
    register(
    @Body()
    body: RegisterDto) {
        return this.registerUser.execute(body);
    }
    @Post('auth/login')
    login(
    @Body()
    body: LoginDto) {
        return this.loginUser.execute(body);
    }
}
