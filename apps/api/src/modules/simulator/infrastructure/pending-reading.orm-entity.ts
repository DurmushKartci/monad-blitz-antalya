import { Column, Entity, PrimaryColumn } from 'typeorm';
import type { PendingReading } from '../domain/pending-readings.port';
@Entity('pending_readings')
export class PendingReadingEntity implements PendingReading {
    @PrimaryColumn('text') id!: string;
    @Column('text') kind!: 'production' | 'consumption';
    @Column('text') sourceId!: string;
    @Column('text') marketId!: string;
    @Column('text') userId!: string;
    @Column('bigint') window!: number;
    @Column('double precision') wh!: number;
    @Column('text') state!: 'pending' | 'batch' | 'done' | 'expired';
}
