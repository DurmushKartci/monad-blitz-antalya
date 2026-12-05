'use client';
import { API_ROUTES } from '@gunes-payi/shared';
import type { ServerEvent } from '@gunes-payi/shared';
import sample from '@gunes-payi/shared/mocks/events.sample.json';
import { API_URL, IS_MOCK } from './api';
import { getToken } from './session';

export type TickEvent = Extract<ServerEvent, { type: 'tick' }>;
export type DemoStoppedEvent = Extract<ServerEvent, { type: 'demoStopped' }>;

/** Tick içindeki demo saati ve seçilen pazarın zincir/öngörü değerleri. */
export function readDemoTick(event: TickEvent, marketId: string) {
  return { clock: event.data.clock, market: event.data.markets.find((market) => market.id === marketId) };
}
export type StreamStatus = 'live' | 'off';

/**
 * SSE aboneliği. Gerçek modda fetch stream (`GET /events`, Bearer varsa eklenir, Last-Event-ID ile devam);
 * mock modunda events.sample.json'daki olaylar zamanlayıcıyla döngüde oynatılır (id'ler her turda benzersizleşir).
 * Dönüş: aboneliği kapatan fonksiyon.
 */
export function subscribeEvents(opts: {
  marketId?: string;
  onEvent: (e: ServerEvent) => void;
  onTick?: (e: TickEvent) => void;
  onDemoStopped?: (e: DemoStoppedEvent) => void;
  onStatus?: (s: StreamStatus) => void;
}): () => void {
  return IS_MOCK ? playSample(opts) : streamReal(opts);
}

function playSample({ marketId, onEvent, onTick, onDemoStopped, onStatus }: Parameters<typeof subscribeEvents>[0]) {
  const list = (sample.events as unknown as ServerEvent[]).filter((e) => !marketId || e.marketId === marketId || e.type === 'tick' || e.type === 'demoStopped');
  let i = 0, round = 0, stopped = false;
  onStatus?.('live');
  if (!list.length) return () => {};
  const timer = setInterval(() => {
    if (stopped) return;
    const base = list[i % list.length];
    const event = { ...base, id: `${base.id}-${round}`, at: new Date().toISOString() } as ServerEvent;
    if (event.type === 'tick') onTick?.(event);
    if (event.type === 'demoStopped') onDemoStopped?.(event);
    onEvent(event);
    i++;
    if (i % list.length === 0) round++;
  }, 6000);
  return () => { stopped = true; clearInterval(timer); };
}

function streamReal({ marketId, onEvent, onTick, onDemoStopped, onStatus }: Parameters<typeof subscribeEvents>[0]) {
  const ctrl = new AbortController();
  let lastId: string | undefined;
  let stopped = false;
  let retryTimer: ReturnType<typeof setTimeout> | undefined;
  let wake: (() => void) | undefined;

  async function connect() {
    while (!stopped) {
      try {
        const headers: Record<string, string> = { Accept: 'text/event-stream' };
        const token = getToken();
        if (token) headers.Authorization = `Bearer ${token}`;
        if (lastId) headers['Last-Event-ID'] = lastId;
        const q = marketId ? `?marketId=${encodeURIComponent(marketId)}` : '';
        const res = await fetch(`${API_URL}${API_ROUTES.events.path}${q}`, { headers, signal: ctrl.signal });
        if (!res.ok || !res.body) throw new Error('stream');
        onStatus?.('live');
        const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
        let buf = '';
        try { for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          buf += value;
          let idx: number;
          while ((idx = buf.search(/\r?\n\r?\n/)) >= 0) {
            const frame = buf.slice(0, idx);
            buf = buf.slice(idx).replace(/^\r?\n\r?\n/, '');
            const lines: string[] = [];
            let id: string | undefined;
            for (const line of frame.split(/\r?\n/)) {
              if (line.startsWith('data:')) lines.push(line.slice(5).replace(/^ /, ''));
              else if (line.startsWith('id:')) id = line.slice(3).trim();
            }
            if (id !== undefined && !id.includes('\0')) lastId = id;
            if (lines.length) {
              let event: ServerEvent;
              try { event = JSON.parse(lines.join('\n')) as ServerEvent; }
              catch { continue; }
              if (!event || typeof event.type !== 'string' || typeof event.id !== 'string') continue;
              if (marketId && event.marketId && event.marketId !== marketId && event.type !== 'tick' && event.type !== 'demoStopped') continue;
              if (event.type === 'tick') { onTick?.(event); onEvent(event); continue; }
              if (event.type === 'demoStopped') { onDemoStopped?.(event); onEvent(event); continue; }
              if (['production', 'consumption', 'poolDeposit', 'priceChanged', 'trade', 'certificate', 'claim'].includes(event.type)) onEvent(event);
            }
          }
        } } finally { reader.releaseLock(); }
      } catch {
        if (stopped) return;
      }
      if (stopped) return;
      onStatus?.('off');
      await new Promise<void>((resolve) => { wake = resolve; retryTimer = setTimeout(resolve, 3000); });
    }
  }
  void connect();
  return () => { stopped = true; ctrl.abort(); clearTimeout(retryTimer); wake?.(); };
}
