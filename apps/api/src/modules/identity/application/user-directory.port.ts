import type { User } from '../domain/user';
export const USER_DIRECTORY = Symbol('UserDirectory');
export interface UserDirectory {
    get(id: string, secrets?: boolean): Promise<User | null>;
    demoIds(emails: string[]): Promise<string[]>;
}
