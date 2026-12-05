const { spawn } = require('node:child_process');
const { randomBytes } = require('node:crypto');
const { once } = require('node:events');
const { Client } = require('pg');
const assert = require('node:assert/strict');
const net = require('node:net');
async function main() {
  const probe = net.createServer();
  await new Promise((resolve, reject) => { probe.once('error', reject); probe.listen(4100, '127.0.0.1', resolve); });
  await new Promise(resolve => probe.close(resolve));
  const env = { ...process.env, DATABASE_URL: 'postgresql://localhost:5432/gunes_payi_dev', JWT_SECRET: randomBytes(32).toString('hex'), WALLET_ENC_KEY: randomBytes(32).toString('hex'), INDEXER_ENABLED: 'false', SIMULATOR_ENABLED: 'false', AUTOMATION_ENABLED: 'false', PORT: '4100' };
  for (const key of ['FUNDER_PRIVATE_KEY', 'METER_PRIVATE_KEY', 'AUTOMATION_PRIVATE_KEY']) delete env[key];
  const child = spawn('npm', ['--prefix', 'apps/api', 'run', 'start:dev'], { env, detached: true, stdio: 'ignore' });
  const exit = once(child, 'exit');
  try {
    let response;
    const deadline = Date.now() + 15000;
    while (Date.now() < deadline) {
      try { const current = await fetch('http://127.0.0.1:4100/markets'); if (current.ok) { response = await current.json(); break; } } catch {}
      if (child.exitCode !== null) throw new Error('Geliştirme sunucusu erken kapandı.');
      await new Promise(resolve => setTimeout(resolve, 200));
    }
    assert(response, '4100 üzerinde /markets yanıt vermedi.');
    const db = new Client({ connectionString: env.DATABASE_URL }); await db.connect();
    try {
      const { rows } = await db.query('SELECT id FROM markets ORDER BY id');
      assert.deepEqual(response.markets.map(market => market.id).sort(), rows.map(row => row.id).sort());
      console.log('PASS: start:dev 4100, all background senders disabled, GET /markets matches gunes_payi_dev.');
    } finally { await db.end(); }
  } finally {
    try { process.kill(-child.pid, 'SIGTERM'); } catch {}
    await exit;
  }
}
main().catch(() => { console.error('FAIL: 4100 /markets smoke; check database and port availability.'); process.exitCode = 1; });
