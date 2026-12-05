import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { ApiClient } from './client.ts';
import { createServer } from './tools.ts';
for (const name of ['pazarlari_listele', 'demo_saati']) {
  test(`yerel backend 4102: ${name}`, async () => {
    const server = createServer(new ApiClient({ url: 'http://localhost:4102' }));
    const client = new Client({ name: 'live-test', version: '1' });
    const [ct, st] = InMemoryTransport.createLinkedPair();
    try {
      await server.connect(st); await client.connect(ct);
      const r = await client.callTool({ name, arguments: {} });
      assert.ok(!r.isError, `4102 doğrulanamadı: ${JSON.stringify(r.content)}`);
      assert.ok(r.structuredContent);
      const d = r.structuredContent as Record<string, unknown>;
      if (name === 'pazarlari_listele') assert.ok(Array.isArray(d.pazarlar));
      else { assert.equal(typeof d.running, 'boolean'); assert.ok(Number.isFinite(Date.parse(d.demoTime as string))); }
    } finally { await client.close(); await server.close(); }
  });
}
