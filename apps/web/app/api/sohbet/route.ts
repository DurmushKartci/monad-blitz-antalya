import Anthropic from '@anthropic-ai/sdk';
import { NextRequest, NextResponse } from 'next/server';
import { checkSameOrigin } from '@/lib/same-origin';
import { BAGLAM } from '@/lib/sohbet/baglam';
import { mesajlariHazirla } from '@/lib/sohbet/mesajlar';

export const runtime = 'nodejs';
const sayaclar = new Map<string, { adet: number; bitis: number }>();
const KAPSAM_DISI = 'Yalnız Güneş Payı hakkında yardımcı olabilirim; “Fiyat nasıl oluşur?” veya “Güneş Payı’nda sertifika nasıl alınır?” diye sorabilirsin.';
function cevap(metin: string, status = 200) {
  return NextResponse.json({ metin }, { status, headers: { 'Cache-Control': 'no-store' } });
}

export async function POST(request: NextRequest) {
  if (checkSameOrigin(request)) return cevap('Bu kaynaktan sohbet isteği kabul edilmiyor.', 403);
  const simdi = Date.now();
  for (const [ip, sayac] of sayaclar) if (sayac.bitis <= simdi) sayaclar.delete(ip);
  // Trusted ingress must overwrite x-forwarded-for (same deployment trust as same-origin).
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
  const sayac = sayaclar.get(ip) ?? { adet: 0, bitis: simdi + 60_000 };
  if (sayac.adet >= 10) return cevap('Çok sık soru gönderdin. Bir dakika sonra tekrar dene.', 429);
  sayac.adet++;
  sayaclar.set(ip, sayac);

  let body;
  try {
    // Bound the body before parsing, including discarded history, without logging it.
    const reader = request.body?.getReader();
    if (!reader) return cevap('Geçerli bir soru gönder.', 400);
    let size = 0;
    const chunks: Uint8Array[] = [];
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 100_000) { await reader.cancel(); return cevap('Mesaj çok uzun.', 400); }
      chunks.push(value);
    }
    body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch { return cevap('Geçerli bir soru gönder.', 400); }
  if (!body || typeof body.soru !== 'string' || !body.soru.trim() || body.soru.length > 800 ||
      !Array.isArray(body.gecmis) || body.gecmis.some((m: unknown) => {
        if (!m || typeof m !== 'object') return true;
        const v = m as Record<string, unknown>;
        return !['kullanici', 'asistan'].includes(String(v.rol)) || typeof v.metin !== 'string' || !v.metin.trim() || v.metin.length > 2000;
      })) return cevap('Soru en fazla 800, geçmiş mesajları en fazla 2000 karakter olmalı.', 400);

  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) return cevap('Asistan şu an yapılandırılmamış.', 503);
  try {
    const client = new Anthropic({ apiKey, timeout: 14000, maxRetries: 1 });
    const msg = await client.messages.create({
      model: 'claude-haiku-5-5', max_tokens: 1500, output_config: { effort: 'low' },
      system: [{ type: 'text', text: BAGLAM, cache_control: { type: 'ephemeral' } }],
      messages: mesajlariHazirla(body.soru.trim(), body.gecmis),
    });
    if (msg.stop_reason === 'refusal') return cevap(KAPSAM_DISI);
    const metin = msg.content.filter(b => b.type === 'text').map(b => b.text).join('\n\n').trim();
    return metin ? cevap(metin) : cevap('Asistan yanıt üretemedi. Tekrar dene.', 502);
  } catch (error) {
    if (error instanceof Anthropic.RateLimitError) return cevap('Asistan şu an yoğun. Birazdan tekrar dene.', 429);
    if (error instanceof Anthropic.APIError) return cevap('Asistana şu an ulaşılamıyor. Birazdan tekrar dene.', 502);
    return cevap('Sohbet tamamlanamadı. Birazdan tekrar dene.', 502);
  }
}
