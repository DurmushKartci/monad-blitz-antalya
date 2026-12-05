import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';
@Entity('users')
export class UserEntity {
    @PrimaryGeneratedColumn('uuid')
    id!: string;
    @Column('text')
    name!: string;
    @Column('text', {
        unique: true
    })
    email!: string;
    @Column('text', {
        name: 'password_hash', select: false
    })
    passwordHash!: string;
    @Column('text', {
        unique: true
    })
    wallet!: string;
    @Column('text', {
        name: 'encrypted_key', select: false
    })
    encryptedKey!: string;
    @CreateDateColumn({
        name: 'created_at', type: 'timestamptz'
    })
    createdAt!: Date;
}
