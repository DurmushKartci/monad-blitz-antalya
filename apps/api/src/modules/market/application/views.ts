import type { Snapshot } from '../domain/snapshot';
export const snapshotDto = ({ id: _id, ...snapshot }: Snapshot) => snapshot;
