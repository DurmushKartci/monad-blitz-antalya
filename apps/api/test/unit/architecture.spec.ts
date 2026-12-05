import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
const source = resolve(__dirname, '../../src');
function files(dir: string): string[] {
    return readdirSync(dir, {
        withFileTypes: true
    }).flatMap(item => item.isDirectory() ? files(join(dir, item.name)) : item.name.endsWith('.ts') ? [join(dir, item.name)] : []);
}
describe('Onion dependency boundaries', () => {
    it('has no dependency cycles between modules (including type-only imports)', () => {
        const graph = new Map<string, Set<string>>();
        for (const path of files(join(source, 'modules'))) {
            const own = path.split('/modules/')[1].split('/')[0];
            if (!graph.has(own)) graph.set(own, new Set());
            for (const match of readFileSync(path, 'utf8').matchAll(/from\s*['"]([.][^'"]+)/g)) {
                const target = resolve(path, '..', match[1]);
                if (!target.includes('/modules/')) continue;
                const other = target.split('/modules/')[1].split('/')[0];
                if (own !== other) graph.get(own)!.add(other);
            }
        }
        const visited = new Set<string>(), active: string[] = [];
        function visit(name: string) {
            if (active.includes(name)) throw new Error(`Module cycle: ${[...active, name].join(' -> ')}`);
            if (visited.has(name)) return;
            active.push(name);
            for (const next of graph.get(name) || []) visit(next);
            active.pop(); visited.add(name);
        }
        for (const name of graph.keys()) visit(name);
    });
    it('keeps domain and application free of frameworks and concrete adapters', () => {
        for (const path of files(source).filter(path => /\/(domain|application)\//.test(path))) {
            const imports = [...readFileSync(path, 'utf8').matchAll(/(?:from\s*|import\s*\()\s*['"]([^'"]+)/g)].map(match => match[1]);
            expect({
                path, forbidden: imports.filter(name => /^(@nestjs|typeorm|viem)(\/|$)/.test(name) || name.includes('/infrastructure/') || name.includes('/presentation/'))
            }).toEqual({
                path, forbidden: []
            });
            if (path.includes('/domain/'))
                expect({
                    path, outward: imports.filter(name => name.includes('/application/'))
                }).toEqual({
                    path, outward: []
                });
        }
    });
    it('only crosses module boundaries through exported application surfaces', () => {
        for (const path of files(join(source, 'modules')).filter(path => /\/(domain|application|presentation)\//.test(path))) {
            const own = path.split('/modules/')[1].split('/')[0];
            for (const match of readFileSync(path, 'utf8').matchAll(/from\s*['"]([.][^'"]+)/g)) {
                const target = resolve(path, '..', match[1]);
                if (!target.includes('/modules/'))
                    continue;
                const [other, layer] = target.split('/modules/')[1].split('/');
                if (other !== own)
                    expect({
                        path, target, layer
                    }).toEqual({
                        path, target, layer: 'application'
                    });
            }
        }
    });
});
