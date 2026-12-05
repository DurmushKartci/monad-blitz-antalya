import { API_ROUTES } from '@gunes-payi/shared';
import { NextRequest, NextResponse } from 'next/server';
import { backendCall, SESSION_COOKIE } from '@/lib/server-api';
import { ApiException, type ApiKey } from '@/lib/transport';

const keys = new Set(Object.keys(API_ROUTES).filter(k => !['events', 'login', 'register'].includes(k)));
export async function POST(request: NextRequest, { params }: { params: Promise<{ key: string }> }) {
  const { key } = await params;
  if (!keys.has(key)) return NextResponse.json({ error: { code: 'NOT_FOUND', message: 'Böyle bir işlem yok.' } }, { status: 404 });
  const origin = request.headers.get('origin');
  if ((origin && origin !== request.nextUrl.origin) || request.headers.get('sec-fetch-site') === 'cross-site') return new NextResponse(null, { status: 403 });
  try {
    const req = await request.json();
    const data = await backendCall(key as ApiKey, req, request.cookies.get(SESSION_COOKIE)?.value);
    return NextResponse.json(data, { headers: { 'Cache-Control': 'no-store' } });
  } catch (e) {
    const err = e instanceof ApiException ? e : new ApiException(400, 'BAD_REQUEST', 'İstek işlenemedi.');
    const response = NextResponse.json({ error: { code: err.code, message: err.message } }, { status: err.status });
    if (err.status === 401) response.cookies.delete(SESSION_COOKIE);
    return response;
  }
}
