import { Global, Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DataSourceOptions } from 'typeorm';
import { ENTITIES } from './entities';
export function databaseOptions(): DataSourceOptions {
    const url = process.env.DATABASE_URL || 'postgresql://localhost:5432/gunes_payi_dev';
    const parsed = new URL(url);
    if (process.env.NODE_ENV === 'test' && (!['localhost', '127.0.0.1'].includes(parsed.hostname) || parsed.pathname !== '/gunes_payi_test')) {
        throw new Error('Testler yalnız yerel gunes_payi_test veritabanında çalışır.');
    }
    return {
        type: 'postgres', url, entities: ENTITIES, synchronize: true, logging: false
    };
}
@Global()
@Module({
    imports: [TypeOrmModule.forRootAsync({
            useFactory: databaseOptions
        })], exports: [TypeOrmModule]
})
export class DatabaseModule {
}
