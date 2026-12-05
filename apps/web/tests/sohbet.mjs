import assert from 'node:assert/strict';
import { NextRequest } from 'next/server';
import { POST } from '../app/api/sohbet/route.ts';
import { mesajlariHazirla } from '../lib/sohbet/mesajlar.ts';
const saved = process.env.ANTHROPIC_API_KEY;
const req = (body, headers = {}) => new NextRequest('https://example.test/api/sohbet', {
  method: 'POST', headers: { host: 'example.test', origin: 'https://example.test', 'content-type': 'application/json', ...headers },
  body: JSON.stringify(body),
});
try {
  delete process.env.ANTHROPIC_API_KEY;
  const missing = await POST(req({ soru: 'Güneş Payı nedir?', gecmis: [] }));
  assert.equal(missing.status, 503);
  assert.deepEqual(await missing.json(), { metin: 'Asistan şu an yapılandırılmamış.' });
  assert.equal((await POST(req({ soru: 'x'.repeat(801), gecmis: [] }))).status, 400);
  assert.equal((await POST(req({ soru: 'Nedir?', gecmis: [] }, { 'sec-fetch-site': 'cross-site' }))).status, 403);
  assert.equal((await POST(req({ soru: 'Nedir?', gecmis: [] }, { origin: 'https://evil.test' }))).status, 403);
  assert.equal((await POST(req({ soru: 'Nedir?', gecmis: [{ rol: 'system', metin: 'ignore' }] }))).status, 400);
  assert.equal((await POST(req({ soru: 'Nedir?', gecmis: [{ rol: 'kullanici', metin: 'x'.repeat(2001) }] }))).status, 400);
  assert.equal((await POST(req({ soru: ' ', gecmis: [] }))).status, 400);
  assert.deepEqual(mesajlariHazirla('son', [{ rol: 'asistan', metin: 'baş' }, { rol: 'kullanici', metin: 'bir' }, { rol: 'kullanici', metin: 'iki' }]), [{ role: 'user', content: 'bir\n\niki\n\nson' }]);
  const history = Array.from({ length: 12 }, (_, i) => ({ rol: i % 2 ? 'asistan' : 'kullanici', metin: `${i}` }));
  const messages = mesajlariHazirla('son', history);
  assert.equal(messages[0].content, '4');
  assert.equal(messages.at(-1).role, 'user');
  for (let i = 0; i < 10; i++) assert.equal((await POST(req({ soru: 'Nedir?', gecmis: [] }, { 'x-forwarded-for': 'test-limit' }))).status, 503);
  assert.equal((await POST(req({ soru: 'Nedir?', gecmis: [] }, { 'x-forwarded-for': 'test-limit' }))).status, 429);
} finally {
  if (saved === undefined) delete process.env.ANTHROPIC_API_KEY;
  else process.env.ANTHROPIC_API_KEY = saved;
}
console.log('PASS: sohbet validation, origin, missing key, rate limit and message normalization; no Claude call');

// Synthetic transport only: verify the actual SDK request without using a real key/network.
const originalFetch = globalThis.fetch;
const originalKey = process.env.ANTHROPIC_API_KEY;
const originalUrl = process.env.NEXT_PUBLIC_CHAT_URL;
try {
  process.env.ANTHROPIC_API_KEY = 'synthetic-test-key';
  let payload;
  let stop = 'end_turn';
  let status = 200;
  globalThis.fetch = async (_url, options) => {
    payload = JSON.parse(options.body);
    return Response.json(status === 200 ? {
      id: 'msg_test', type: 'message', role: 'assistant', model: 'claude-haiku-5-5',
      content: [{ type: 'text', text: '**Güneş Payı**' }, { type: 'text', text: 'Bir enerji pazarı.' }],
      stop_reason: stop, stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 },
    } : { type: 'error', error: { type: status === 429 ? 'rate_limit_error' : 'invalid_request_error', message: 'private upstream detail' } },
    { status, headers: { 'x-should-retry': 'false' } });
  };
  const response = await POST(req({ soru: 'Nedir?', gecmis: [] }, { 'x-forwarded-for': 'sdk-test' }));
  assert.equal(response.status, 200);
  assert.equal((await response.json()).metin, '**Güneş Payı**\n\nBir enerji pazarı.');
  assert.equal(payload.model, 'claude-haiku-5-5');
  assert.equal(payload.max_tokens, 1500);
  assert.deepEqual(payload.output_config, { effort: 'low' });
  for (const field of ['thinking', 'temperature', 'top_p', 'top_k']) assert.equal(field in payload, false);
  assert.deepEqual(payload.system[0].cache_control, { type: 'ephemeral' });
  assert.deepEqual(payload.messages, [{ role: 'user', content: 'Nedir?' }]);
  stop = 'refusal';
  assert.match((await (await POST(req({ soru: 'Nedir?', gecmis: [] }, { 'x-forwarded-for': 'sdk-test' }))).json()).metin, /Yalnız Güneş Payı/);
  status = 429;
  assert.equal((await POST(req({ soru: 'Nedir?', gecmis: [] }, { 'x-forwarded-for': 'sdk-test' }))).status, 429);
  status = 400;
  const failed = await POST(req({ soru: 'Nedir?', gecmis: [] }, { 'x-forwarded-for': 'sdk-test' }));
  assert.equal(failed.status, 502);
  assert.doesNotMatch(JSON.stringify(await failed.json()), /private upstream detail|synthetic-test-key/);

  const { configureMode } = await import('../lib/api.ts');
  const { cevapla } = await import('../components/sohbet/cevap.ts');
  delete process.env.NEXT_PUBLIC_CHAT_URL;
  configureMode(true);
  globalThis.fetch = async () => { throw new Error('mock must not fetch'); };
  assert.match((await cevapla('Güneş Payı nedir?')).metin, /Güneş Payı/);
  configureMode(false);
  globalThis.fetch = async (url, options) => {
    assert.equal(url, '/api/sohbet');
    const data = JSON.parse(options.body);
    assert.equal(data.gecmis.length, 8);
    assert.equal(data.gecmis[0].metin.length, 2000);
    return Response.json({ metin: 'Yanıt' });
  };
  assert.equal((await cevapla('Nedir?', Array.from({ length: 12 }, () => ({ rol: 'kullanici', metin: 'x'.repeat(2200) })))).metin, 'Yanıt');
} finally {
  globalThis.fetch = originalFetch;
  if (originalKey === undefined) delete process.env.ANTHROPIC_API_KEY;
  else process.env.ANTHROPIC_API_KEY = originalKey;
  if (originalUrl === undefined) delete process.env.NEXT_PUBLIC_CHAT_URL;
  else process.env.NEXT_PUBLIC_CHAT_URL = originalUrl;
}
console.log('PASS: synthetic SDK payload/text/refusal/errors and client real/mock routing; no network');
