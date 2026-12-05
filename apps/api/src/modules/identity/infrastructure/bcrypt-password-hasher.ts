import { compare, hash } from 'bcrypt';
import { PasswordHasher } from '../domain/password-hasher.port';
export class BcryptPasswordHasher implements PasswordHasher {
    hash(value: string) {
        return hash(value, 12);
    }
    compare(value: string, digest: string) {
        return compare(value, digest);
    }
}
