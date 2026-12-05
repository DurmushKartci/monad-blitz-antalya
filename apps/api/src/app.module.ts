import 'reflect-metadata';
import { Module, ValidationPipe } from '@nestjs/common';
import { APP_FILTER, APP_PIPE } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { TypeOrmModule } from '@nestjs/typeorm';
import { databaseOptions, required } from './config';
import { ENTITIES } from './entities';
import { AuthGuard, AuthService } from './auth';
import { ChainService } from './chain/chain.service';
import { ApiService } from './api.service';
import { ApiController } from './controller';
import { ApiExceptionFilter } from './errors';
import { ProjectionService } from './projection';
import { RuntimeService } from './runtime';
@Module({
  imports: [TypeOrmModule.forRootAsync({ useFactory: databaseOptions }), TypeOrmModule.forFeature(ENTITIES), JwtModule.registerAsync({ useFactory: () => {
    const secret = required('JWT_SECRET');
    if (secret.length < 32) throw new Error('JWT_SECRET en az 32 karakter olmalı.');
    return { secret, signOptions: { expiresIn: 3600, algorithm: 'HS256' as const } };
  } })],
  controllers: [ApiController],
  providers: [AuthService, AuthGuard, ChainService, ApiService, ProjectionService, RuntimeService,
    { provide: APP_PIPE, useValue: new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }) },
    { provide: APP_FILTER, useClass: ApiExceptionFilter }],
})
export class AppModule {}
