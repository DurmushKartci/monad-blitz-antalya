'use client';
import type { ServerEvent } from '@gunes-payi/shared';
import sample from '@gunes-payi/shared/mocks/events.sample.json';
import { API_URL, IS_MOCK } from './api';
import { getToken } from './session';

export type StreamStatus = 'live' | 'off';

/**
 * SSE aboneliği. Gerçek modda fetch stream (`GET /events`, Bearer varsa eklenir, Last-Event-ID ile devam);
 * mock modunda events.sample.json'daki olaylar zamanlayıcıyla döngüde oynatılır (id'ler her turda benzersizleşir).
 * Dönüş: aboneliği kapatan fonksiyon.
 */
export function subscribeEvents(opts: {
  marketId?: string;
  onEvent: (e: ServerEvent) => void;
  onStatus?: (s: StreamStatus) => void;
}): () => void {
  return IS_MOCK ? playSample(opts) : streamReal(opts);
}

function playSample({ marketId, onEvent, onStatus }: Parameters<typeof subscribeEvents>[0]) {
  const list = (sample.events as unknown as ServerEvent[]).filter((e) => !marketId || e.marketId === marketId);
  let i = 0, round = 0, stopped = false;
  onStatus?.('live');
  if (!list.length) return () => {};
  const timer = setInterval(() => {
    if (stopped) return;
    const base = list[i % list.length];
    onEvent({ ...base, id: `${base.id}-${round}`, at: new Date().toISOString() } as ServerEvent);
    i++;
    if (i % list.length === 0) round++;
  }, 6000);
  return () => { stopped = true; clearInterval(timer); };
}

function streamReal({ marketId, onEvent, onStatus }: Parameters<typeof subscribeEvents>[0]) {
  const ctrl = new AbortController();
  let lastId: string | undefined;
  let stopped = false;

  async function connect() {
    while (!stopped) {
      try {
        const headers: Record<string, string> = { Accept: 'text/event-stream' };
        const token = getToken();
        if (token) headers.Authorization = `Bearer ${token}`;
        if (lastId) headers['Last-Event-ID'] = lastId;
        const q = marketId ? `?marketId=${encodeURIComponent(marketId)}` : '';
        const res = await fetch(`${API_URL}/events${q}`, { headers, signal: ctrl.signal });
        if (!res.ok || !res.body) throw new Error('stream');
        onStatus?.('live');
        const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
        let buf = '';
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          buf += value;
          let idx: number;
          while ((idx = buf.search(/\r?\n\r?\n/)) >= 0) {
            const frame = buf.slice(0, idx);
            buf = buf.slice(idx).replace(/^\r?\n\r?\n/, '');
            let data = '', id: string | undefined;
            for (const line of frame.split(/\r?\n/)) {
              if (line.startsWith('data:')) data += line.slice(5).trimStart();
              else if (line.startsWith('id:')) id = line.slice(3).trim();
            }
            if (id) lastId = id;
            if (data) { try { onEvent(JSON.parse(data) as ServerEvent); } catch { /* bozuk çerçeve atlanır */ } }
          }
        }
      } catch {
        if (stopped) return;
      }
      onStatus?.('off');
      await new Promise((r) => setTimeout(r, 3000));
    }
  }
  void connect();
  return () => { stopped = true; ctrl.abort(); };
}
