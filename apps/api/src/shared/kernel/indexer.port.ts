export const INDEXER = Symbol('Indexer');
export interface Indexer {
    syncTo(block: bigint): Promise<void>;
}
