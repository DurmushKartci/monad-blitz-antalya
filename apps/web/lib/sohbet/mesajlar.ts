import type { MessageParam } from '@anthropic-ai/sdk/resources/messages';

export function mesajlariHazirla(soru: string, gecmis: { rol: 'kullanici' | 'asistan'; metin: string }[]): MessageParam[] {
  const messages: { role: 'user' | 'assistant'; content: string }[] = [];
  for (const m of [...gecmis.slice(-8), { rol: 'kullanici', metin: soru }]) {
    const role = m.rol === 'kullanici' ? 'user' : 'assistant';
    if (!messages.length && role === 'assistant') continue;
    const last = messages.at(-1);
    if (last?.role === role) last.content += `\n\n${m.metin}`;
    else messages.push({ role, content: m.metin });
  }
  return messages;
}
