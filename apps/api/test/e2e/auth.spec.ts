import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import 'reflect-metadata';
import request from 'supertest';
import { DataSource, In } from 'typeorm';
import { privateKeyToAccount } from 'viem/accounts';
import type { LoginResponse, MeResponse, RegisterResponse } from '../../../../packages/shared/src/api';
import { priceAt as sharedPrice } from '../../../../packages/shared/src/price.ts';
import { AppModule } from '../../src/app.module';
import { RegisterDemoUser } from '../../src/modules/onboarding/application/register-demo-user.usecase';
import { UserEntity } from '../../src/modules/identity/infrastructure/user.orm-entity';
import { priceAt as backendPrice } from '../../src/modules/market/domain/pricing';
import { consumptionWh } from '../../src/modules/simulator/domain/consumption-profile';
import { productionWh } from '../../src/modules/simulator/domain/solar-curve';
import { decryptKey, encryptKey } from '../../src/modules/wallet/infrastructure/aes-gcm-wallet-vault';
import { CHAIN_GATEWAY } from '../../src/shared/chain/chain-gateway.port';
import { MARKET_READER } from '../../src/shared/kernel/market.port';
import { ReadingEntity, TradeEntity, CertificateEntity } from '../../src/shared/persistence/entities';
import { amount, txRef } from '../../src/shared/kernel/units';
import { databaseOptions } from '../../src/shared/persistence/database.module';
const secret = '11'.repeat(32), anotherSecret = '22'.repeat(32);
describe('AES-256-GCM', () => {
    it('roundtrips a key, uses random IVs, rejects a wrong key and tampering', () => {
        const original = 'synthetic-test-value';
        const encrypted = encryptKey(original, secret);
        expect(decryptKey(encrypted, secret)).toBe(original);
        expect(encryptKey(original, secret)).not.toBe(encrypted);
        expect(() => decryptKey(encrypted, anotherSecret)).toThrow();
        const parts = encrypted.split(':');
        parts[2] = (parts[2][0] === 'a' ? 'b' : 'a') + parts[2].slice(1);
        expect(() => decryptKey(parts.join(':'), secret)).toThrow();
        expect(() => encryptKey(original, 'invalid')).toThrow();
    });
});
describe('Shared price and meter models', () => {
    const market = {
        refPrice: amount(1000000000000000n), refSupplyWh: 20000, floor: amount(400000000000000n), cap: amount(3000000000000000n)
    };
    it('uses the shared formula at zero, cap, reference, floor and intermediate supply', () => {
        for (const supply of [0, 1, 1000, 10000, 20000, 50000, 1000000])
            expect(backendPrice(supply, market)).toBe(sharedPrice(supply, market));
        expect(backendPrice(0, market)).toBe(market.cap.mon);
        expect(backendPrice(20000, market)).toBe(market.refPrice.mon);
        expect(backendPrice(1000000, market)).toBe(market.floor.mon);
        expect(() => backendPrice(-1, market)).toThrow();
    });
    it('has no night production and has morning/evening consumption peaks', () => {
        expect(productionWh(6, 3, 0.25, 1)).toBe(0);
        expect(productionWh(6, 13, 0.25, 1)).toBe(1500);
        expect(consumptionWh('home', 19, 0.25)).toBeGreaterThan(consumptionWh('home', 3, 0.25));
    });
});
describe('PostgreSQL auth e2e (only gunes_payi_test)', () => {
    let app: INestApplication, db: DataSource;
    const emails: string[] = [], password = 'synthetic-password-12';
    const fund = jest.fn(async () => ({
        tx: txRef(''), gasFunding: amount(0n), gasTopup: {
            status: 'failed' as const
        }
    }));
    beforeAll(async () => {
        process.env.NODE_ENV = 'test';
        process.env.DATABASE_URL = 'postgresql://localhost:5432/gunes_payi_test';
        process.env.JWT_SECRET = 'synthetic-test-jwt-secret-at-least-32-chars';
        process.env.WALLET_ENC_KEY = secret;
        process.env.INDEXER_ENABLED = process.env.SIMULATOR_ENABLED = process.env.AUTOMATION_ENABLED = 'false';
        const module = await Test.createTestingModule({
            imports: [AppModule]
        }).overrideProvider(CHAIN_GATEWAY).useValue({
            fund
        }).overrideProvider(MARKET_READER).useValue({
            get: async () => ({ id: '3', floor: amount(400000000000000n), cap: amount(3000000000000000n) })
        }).compile();
        app = module.createNestApplication();
        await app.init();
        db = app.get(DataSource);
    });
    afterAll(async () => {
        if (db && emails.length) {
            const users = await db.getRepository(UserEntity).findBy({ email: In(emails) });
            for (const user of users) {
                const connectionId = `sim:${user.id}:connection`;
                await db.getRepository(ReadingEntity).delete({ sourceId: In([`sim:${user.id}:panel`, connectionId]) });
                await db.getRepository(TradeEntity).delete({ connectionId });
                await db.getRepository(CertificateEntity).delete({ connectionId });
            }
            await db.getRepository(UserEntity).delete({ email: In(emails) });
        }
        if (app)
            await app.close();
    });
    it('registers despite failed gas topup, logs in, serves /me, and never leaks secrets', async () => {
        const email = `gpd4-${randomUUID()}@example.invalid`;
        emails.push(email);
        let releaseFunding!: () => void;
        const fundingGate = new Promise<void>(resolve => { releaseFunding = resolve; });
        fund.mockImplementationOnce(async () => {
            await fundingGate;
            return { tx: txRef(''), gasFunding: amount(0n), gasTopup: { status: 'failed' as const } };
        });
        const registered = await request(app.getHttpServer()).post('/auth/register').send({
            email, name: 'Test Kullanıcısı', password
        }).expect(201).catch(error => {
            releaseFunding();
            throw error;
        });
        const body: RegisterResponse & {
            gasTopup: {
                status: string;
            };
            onboarding: { status: 'pending' | 'done' | 'failed' };
        } = registered.body;
        try {
            expect(body.gasTopup.status).toBe('pending');
            expect(body.onboarding.status).toBe('pending');
            expect(app.get(RegisterDemoUser).status(body.user.id)).toEqual({ status: 'pending' });
        } finally {
            releaseFunding();
        }
        // Drain the controlled funding failure and its background catch handler.
        await new Promise<void>(resolve => setImmediate(resolve));
        expect(app.get(RegisterDemoUser).status(body.user.id)).toEqual({ status: 'failed' });
        expect(body.gasFunding.wei).toBe('0');
        expect(body.user.email).toBe(email);
        expect(body.user.walletAddress).toMatch(/^0x[a-f\d]{40}$/);
        expect(fund).toHaveBeenCalledWith(expect.stringMatching(/^0x[a-fA-F\d]{40}$/));
        const stored = await db.getRepository(UserEntity).createQueryBuilder('u').addSelect(['u.passwordHash', 'u.encryptedKey']).where('u.id = :id', {
            id: body.user.id
        }).getOneOrFail();
        expect(stored.passwordHash).toMatch(/^\$2[aby]\$/);
        expect(stored.passwordHash).not.toBe(password);
        const key = decryptKey(stored.encryptedKey);
        expect(privateKeyToAccount(key as `0x${string}`).address.toLowerCase()).toBe(stored.wallet);
        const login = await request(app.getHttpServer()).post('/auth/login').send({
            email: email.toUpperCase(), password
        }).expect(201);
        const session: LoginResponse = login.body;
        expect(session.tokenType).toBe('Bearer');
        const me = await request(app.getHttpServer()).get('/me').set('Authorization', `Bearer ${session.accessToken}`).expect(200);
        const profile: MeResponse = me.body;
        expect(profile.user).toEqual(body.user);
        for (const response of [registered, login, me]) {
            expect(response.text).not.toContain(password);
            expect(response.text).not.toContain(key);
            expect(response.text).not.toMatch(/passwordHash|password_hash|encryptedKey|encrypted_key|privateKey/);
        }
        const duplicate = await request(app.getHttpServer()).post('/auth/register').send({
            email, name: 'Duplicate', password
        }).expect(409);
        expect(duplicate.body.error.code).toBe('EMAIL_EXISTS');
        await request(app.getHttpServer()).get('/users/someone-else').set('Authorization', `Bearer ${session.accessToken}`).expect(403);
        await request(app.getHttpServer()).post('/deposit').set('Authorization', `Bearer ${session.accessToken}`).send({
            connectionId: '1'
        }).expect(400);
    });
    it('rejects invalid credentials, malformed JWT and short passwords with ApiError', async () => {
        const bad = await request(app.getHttpServer()).post('/auth/login').send({
            email: 'missing@example.invalid', password
        }).expect(401);
        expect(bad.body).toEqual({
            error: {
                code: 'INVALID_CREDENTIALS', message: expect.any(String)
            }
        });
        await request(app.getHttpServer()).get('/me').expect(401);
        await request(app.getHttpServer()).get('/me').set('Authorization', 'Bearer bad').expect(401);
        await request(app.getHttpServer()).post('/auth/register').send({
            email: 'short@example.invalid', name: 'Test', password: '123'
        }).expect(400);
    });
    it('serves the stopped clock and protects real admin HTTP routes with an exact token', async () => {
        const previous = process.env.ADMIN_TOKEN;
        try {
            delete process.env.ADMIN_TOKEN;
            const clock = await request(app.getHttpServer()).get('/clock').expect(200);
            expect(clock.body).toMatchObject({ running: false, secondsPerSlot: 1 });
            await request(app.getHttpServer()).post('/admin/demo/start').expect(401);
            process.env.ADMIN_TOKEN = 'synthetic-admin-token';
            await request(app.getHttpServer()).post('/admin/demo/start').set('x-admin-token', 'wrong').expect(401);
            const started = await request(app.getHttpServer()).post('/admin/demo/start').set('x-admin-token', 'synthetic-admin-token').expect(201);
            expect(started.body.running).toBe(true);
            const stopped = await request(app.getHttpServer()).post('/admin/demo/stop').set('x-admin-token', 'synthetic-admin-token').expect(201);
            expect(stopped.body.running).toBe(false);
            const spend = await request(app.getHttpServer()).get('/admin/spend').set('x-admin-token', 'synthetic-admin-token').expect(200);
            expect(spend.body).toMatchObject({ lastHourWei: expect.stringMatching(/^\d+$/), totalWei: expect.stringMatching(/^\d+$/) });
        } finally {
            if (previous === undefined) delete process.env.ADMIN_TOKEN; else process.env.ADMIN_TOKEN = previous;
        }
    });
    it('refuses production or non-local databases in test mode', () => {
        const saved = process.env.DATABASE_URL;
        process.env.DATABASE_URL = 'postgresql://remote.invalid/gunes_payi_test';
        expect(() => databaseOptions()).toThrow();
        process.env.DATABASE_URL = 'postgresql://localhost/gunes_payi_dev';
        expect(() => databaseOptions()).toThrow();
        process.env.DATABASE_URL = saved;
    });
});
