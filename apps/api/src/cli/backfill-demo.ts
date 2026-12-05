import { NestFactory } from '@nestjs/core';
import { DataSource } from 'typeorm';
import { AppModule } from '../app.module';
import { RegisterDemoUser } from '../modules/onboarding/application/register-demo-user.usecase';
import { UserEntity } from '../shared/persistence/entities';
async function main() {
    process.env.DEMO_AUTOSTART = 'false'; process.env.INDEXER_ENABLED = 'false';
    const email = process.argv[process.argv.indexOf('--email') + 1];
    if (!process.argv.includes('--email') || !email) throw new Error('--email gerekli');
    const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error'] });
    try {
        const user = await app.get(DataSource).getRepository(UserEntity).findOneByOrFail({ email: email.trim().toLowerCase() });
        const start = Date.now();
        await app.get(RegisterDemoUser).backfill({ id: user.id, name: user.name, walletAddress: user.wallet });
        console.log(JSON.stringify({ status: 'success', elapsedMs: Date.now() - start, chainWrites: 0 }));
    } finally { await app.close(); }
}
void main().catch(() => { console.error('Geçmiş eklenemedi; e-posta ve aynı pazardaki panel/bağlantıyı kontrol edin.'); process.exitCode = 1; });
