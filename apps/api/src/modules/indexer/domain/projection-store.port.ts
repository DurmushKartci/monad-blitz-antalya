import type { ProjectionTables } from '../../../shared/kernel/projections';
export type { ProjectionTables };
export type Table = keyof ProjectionTables;
export interface ProjectionTransaction {
    findOneBy<K extends Table>(table: K, where: Partial<ProjectionTables[K]>): Promise<ProjectionTables[K] | null>;
    findOneByOrFail<K extends Table>(table: K, where: Partial<ProjectionTables[K]>): Promise<ProjectionTables[K]>;
    findBy<K extends Table>(table: K, where: Partial<ProjectionTables[K]>): Promise<ProjectionTables[K][]>;
    find<K extends Table>(table: K, options: {
        where: Partial<ProjectionTables[K]>;
        order: Record<string, 'ASC' | 'DESC'>;
    }): Promise<ProjectionTables[K][]>;
    save<K extends Table>(table: K, record: Partial<ProjectionTables[K]>): Promise<void>;
    upsert<K extends Table>(table: K, record: Partial<ProjectionTables[K]>, keys: string[]): Promise<void>;
    update<K extends Table>(table: K, where: Partial<ProjectionTables[K]>, record: Partial<ProjectionTables[K]>): Promise<void>;
}
export const PROJECTION_STORE = Symbol('ProjectionStore');
export interface ProjectionStore {
    cursor(id: string): Promise<string | undefined>;
    transaction(action: (tx: ProjectionTransaction) => Promise<void>): Promise<void>;
}
