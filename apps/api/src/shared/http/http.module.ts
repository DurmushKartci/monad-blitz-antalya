import { Global, Module, ValidationPipe } from '@nestjs/common';
import { APP_FILTER, APP_PIPE } from '@nestjs/core';
import { ApiExceptionFilter } from './error.filter';
import { JwtGuard } from './jwt.guard';
@Global()
@Module({
    providers: [JwtGuard, {
            provide: APP_PIPE, useValue: new ValidationPipe({
                whitelist: true, forbidNonWhitelisted: true, transform: true
            })
        }, {
            provide: APP_FILTER, useClass: ApiExceptionFilter
        }], exports: [JwtGuard]
})
export class HttpModule {
}
