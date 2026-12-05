import { checkSameOrigin } from '@/lib/same-origin';
import { NextRequest } from 'next/server';
export const dynamic = 'force-dynamic';
/** Public SSE stream; never forwards the session cookie or JWT. */
export async function GET(request: NextRequest) {
  const forbidden = checkSameOrigin(request);
  if (forbidden) return forbidden;
  const base = (process.env.API_URL ?? process.env.NEXT_PUBLIC_API_URL ?? '').replace(/\/+$/, '');
  if (!base) return new Response(null, { status: 404 });
  const market = request.nextUrl.searchParams.get('marketId');
  const query = market ? `?marketId=${encodeURIComponent(market)}` : '';
  const headers: Record<string, string> = { Accept: 'text/event-stream' };
  const last = request.headers.get('last-event-id'); if (last) headers['Last-Event-ID'] = last;
  try {
    const url = new URL(`${base}/events${query}`, request.url);
    const response = await fetch(url, { headers, cache: 'no-store', signal: request.signal });
    return new Response(response.body, { status: response.status, headers: { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform', 'X-Accel-Buffering': 'no' } });
  } catch { return new Response(null, { status: 503 }); }
}
