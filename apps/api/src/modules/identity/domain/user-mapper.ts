import type { PublicUser, User as UserDto } from '../../../../../../packages/shared/src/types';
import { User } from './user';
export const publicUser = (user: User): PublicUser => ({
    id: user.id, name: user.name, walletAddress: user.wallet
});
export const userDto = (user: User): UserDto => ({
    ...publicUser(user), email: user.email, createdAt: user.createdAt.toISOString()
});
