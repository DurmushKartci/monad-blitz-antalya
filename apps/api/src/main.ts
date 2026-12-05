import { NestFactory } from '@nestjs/core';
import 'reflect-metadata';
import { AppModule } from './app.module';
export async function bootstrap() {
    const app = await NestFactory.create(AppModule);
    app.enableCors({
        origin: (process.env.CORS_ORIGIN || 'http://localhost:3000').split(',').map(origin => origin.trim())
    });
    app.enableShutdownHooks();
    await app.listen(Number(process.env.PORT || 4100), '0.0.0.0');
    return app;
}
if (require.main === module)
    void bootstrap().catch(() => {
        process.stderr.write('API başlatılamadı; ortam ve veritabanı ayarlarını kontrol edin.\n');
        process.exitCode = 1;
    });
