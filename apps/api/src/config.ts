import { config } from 'dotenv';
import { resolve } from 'node:path';
import { DataSourceOptions } from 'typeorm';
import { ENTITIES } from './entities';
if (process.env.NODE_ENV !== 'test') config({ path: resolve(__dirname, '../.env') });
// Compiled startup runs from dist/apps/api/src; cwd config is also supported.
if (process.env.NODE_ENV !== 'test') config({ path: resolve(process.cwd(), '.env') });
export function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} ortam değişkeni gerekli.`);
  return value;
}
export const enabled = (name: string) => process.env[name] === 'true';
export function databaseOptions(): DataSourceOptions {
  const url = process.env.DATABASE_URL || 'postgresql://localhost:5432/gunes_payi_dev';
  const parsed = new URL(url);
  if (process.env.NODE_ENV === 'test' && (!['localhost', '127.0.0.1'].includes(parsed.hostname) || parsed.pathname !== '/gunes_payi_test')) {
    throw new Error('Testler yalnız yerel gunes_payi_test veritabanında çalışır.');
  }
  return { type: 'postgres', url, entities: ENTITIES, synchronize: true, logging: false };
}
