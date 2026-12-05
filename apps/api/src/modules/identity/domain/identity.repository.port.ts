import { User } from './user.ts';
export const IDENTITY_REPOSITORY = Symbol('IdentityRepository');
export interface IdentityRepository {
    get(id: string, secrets?: boolean): Promise<User | null>;
    byEmail(email: string, password?: boolean): Promise<User | null>;
    save(input: Partial<User>): Promise<User>;
    demoIds(emails: string[]): Promise<string[]>;
}
