import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const web = process.env.WEB_TEST_URL ?? 'http://localhost:4622';
let cookie = '';
const visible = html => html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '');
async function request(key, body) {
  const res = await fetch(`${web}/api/oturum/${key}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  assert.equal(res.status, 200); cookie = res.headers.get('set-cookie').split(';')[0];
  const data = await res.json(); assert.equal(data.accessToken, undefined); return data;
}
for (const id of ['ayse', 'mehmet', 'elif', 'can']) {
  const fixture = JSON.parse(await readFile(new URL(`../../../packages/shared/mocks/user.${id}.json`, import.meta.url), 'utf8'));
  await request('login', { email: fixture.user.email, password: 'ornek' });
  const response = await fetch(`${web}/hesabim`, { headers: { Cookie: cookie } });
  assert.equal(response.status, 200);
  const body = visible(await response.text());
  assert.ok(body.includes(fixture.user.name.split(' ')[0]));
  for (const panel of fixture.panels) assert.ok(body.includes(panel.name), `${id}: panel SSR`);
  for (const conn of fixture.connections) assert.ok(body.includes(conn.name), `${id}: bağlantı SSR`);
}
await request('register', { name: 'Yeni mock', email: `mock-${Date.now()}@example.invalid`, password: 'mock12345' });
const newAccount = await fetch(`${web}/hesabim`, { headers: { Cookie: cookie } });
assert.equal(newAccount.status, 200); assert.ok(visible(await newAccount.text()).includes('Cüzdanın hazır, ilk adımını seç'));
for (const path of ['/pazarlar', '/pazar/gunesli']) {
  const r = await fetch(web + path); assert.equal(r.status, 200); assert.ok(visible(await r.text()).includes('Güneşli'));
}
const certificate = JSON.parse(await readFile(new URL('../../../packages/shared/mocks/certificate.json', import.meta.url), 'utf8')).certificate;
const certPage = await fetch(`${web}/sertifika/${encodeURIComponent(certificate.no)}`); assert.equal(certPage.status, 200); assert.ok(visible(await certPage.text()).includes(certificate.no));
console.log('PASS: mock SSR dört örnek hesap + yeni hesap, pazarlar, pazar ve sertifika; yalnız mock kayıt');
