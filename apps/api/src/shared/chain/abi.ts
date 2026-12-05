import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
export function sharedFile(name: string): string | undefined {
    return [resolve(__dirname, '../../../../../packages/shared/abi', name), resolve(process.cwd(), 'packages/shared/abi', name), resolve(process.cwd(), '../../packages/shared/abi', name)]
        .find(path => existsSync(path));
}
