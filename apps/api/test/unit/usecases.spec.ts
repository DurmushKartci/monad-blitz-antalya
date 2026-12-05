import { autoBuyQuantity } from '../../src/modules/automation/domain/auto-buy-policy';
import { LoginUser } from '../../src/modules/identity/application/login-user.usecase';
import { RegisterUser } from '../../src/modules/identity/application/register-user.usecase';
import { IdentityRepository } from '../../src/modules/identity/domain/identity.repository.port';
import { CreateWallet } from '../../src/modules/wallet/application/create-wallet.usecase';
import { chainFailure } from '../../src/shared/chain/contract-errors';
import { DomainError } from '../../src/shared/kernel/errors';
import { amount, txRef } from '../../src/shared/kernel/units';
const address = `0x${'ab'.repeat(20)}` as const;
describe('Identity application with port fakes (no database/network)', () => {
    const user = {
        id: 'test', email: 'a@example.invalid', name: 'Ayşe', passwordHash: 'digest', wallet: address, encryptedKey: 'encrypted', createdAt: new Date('2026-12-05T00:00:00Z')
    };
    const users: IdentityRepository = {
        get: jest.fn(async () => user), byEmail: jest.fn(async () => null), save: jest.fn(async (input) => ({
            ...user, ...input
        })), demoIds: jest.fn(async () => [])
    };
    const passwords = {
        hash: jest.fn(async () => 'digest'), compare: jest.fn(async () => true)
    };
    const tokens = {
        issue: jest.fn(() => 'token'), verify: jest.fn(() => ({
            sub: 'test'
        }))
    };
    const wallets = new CreateWallet({
        create: () => ({
            address, encryptedKey: 'encrypted'
        }), decrypt: () => address
    });
    const funding = {
        fund: jest.fn(async () => ({
            tx: txRef(''), gasFunding: amount(0n), gasTopup: {
                status: 'failed' as const
            }
        }))
    };
    beforeEach(() => jest.clearAllMocks());
    it('normalizes identity, persists encrypted material, returns public data despite failed funding', async () => {
        const result = await new RegisterUser(users, passwords, tokens, wallets, funding).execute({
            email: ' A@Example.Invalid ', name: ' Ayşe ', password: 'password'
        });
        expect(users.save).toHaveBeenCalledWith(expect.objectContaining({
            email: 'a@example.invalid', name: 'Ayşe', encryptedKey: 'encrypted', passwordHash: 'digest'
        }));
        expect(result.user).not.toHaveProperty('encryptedKey');
        expect(result.user).not.toHaveProperty('passwordHash');
        expect(result.gasTopup.status).toBe('failed');
    });
    it('rejects bcrypt-truncated passwords before creating a wallet or persisting', async () => {
        await expect(new RegisterUser(users, passwords, tokens, wallets, funding).execute({
            email: user.email, name: user.name, password: 'ü'.repeat(37)
        })).rejects.toMatchObject({
            code: 'PASSWORD_TOO_LONG'
        });
        expect(users.save).not.toHaveBeenCalled();
        expect(funding.fund).not.toHaveBeenCalled();
    });
    it('rejects unknown identities through the password/login ports', async () => {
        await expect(new LoginUser(users, passwords, tokens).execute({
            email: user.email, password: 'password'
        })).rejects.toMatchObject({
            code: 'INVALID_CREDENTIALS'
        });
        expect(tokens.issue).not.toHaveBeenCalled();
    });
});
describe('On-chain automation policy', () => {
    const input = {
        price: 1000n, maxPrice: 1000n, need: 500n, supply: 1000n, deposit: 100n, dailyBudget: 1000n, spent: 0n
    };
    it('bounds by deposit, per-connection daily budget, shortfall/target and pool supply', () => {
        expect(autoBuyQuantity(input)).toBe(100n);
        expect(autoBuyQuantity({
            ...input, spent: 950n
        })).toBe(50n);
        expect(autoBuyQuantity({
            ...input, need: 10n
        })).toBe(10n);
        expect(autoBuyQuantity({
            ...input, supply: 5n
        })).toBe(5n);
    });
    it('rejects exhausted budgets, price limits and zero-value dust', () => {
        expect(autoBuyQuantity({
            ...input, spent: 1001n
        })).toBe(0n);
        expect(autoBuyQuantity({
            ...input, maxPrice: 999n
        })).toBe(0n);
        expect(autoBuyQuantity({
            ...input, price: 1n, need: 1n
        })).toBe(0n);
    });
    it('maps actual custom errors without leaking RPC data', () => {
        try {
            chainFailure({
                cause: {
                    data: {
                        errorName: 'ModeLimit'
                    }
                }, request: 'secret'
            });
        }
        catch (error) {
            expect(error).toBeInstanceOf(DomainError);
            expect((error as DomainError).code).toBe('MODE_LIMIT');
            expect((error as Error).message).not.toContain('secret');
        }
    });
});
