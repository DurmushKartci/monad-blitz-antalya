import { readFileSync } from 'node:fs';
import { sharedFile } from '../chain/abi';
/** undefined env uses deployment defaults; an explicit empty list exposes no markets. */
export function demoMarketIds(env = process.env.DEMO_MARKET_IDS, defaults?: { id: number | string }[]): string[] {
    if (env !== undefined) {
        if (env.trim() === '') return [];
        const ids = env.split(',').map(id => id.trim());
        if (ids.some(id => !/^[1-9]\d*$/.test(id))) throw new Error('DEMO_MARKET_IDS geçersiz.');
        return [...new Set(ids)];
    }
    const file = sharedFile('deployment.json');
    return (defaults ?? (file ? JSON.parse(readFileSync(file, 'utf8')).demoMarkets : []) ?? []).map((m: { id: string | number }) => String(m.id));
}
