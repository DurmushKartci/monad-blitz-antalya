import { checkSameOrigin, requestProtocol } from '@/lib/same-origin';
import { NextRequest, NextResponse } from 'next/server';
import { backendCall, SESSION_COOKIE } from '@/lib/server-api';
import { ApiException } from '@/lib/transport';
export async function POST(request: NextRequest, { params }: { params: Promise<{ action: string }> }) {
  const { action } = await params;
  const forbidden = checkSameOrigin(request);
  if (forbidden) return forbidden;
  if (action === 'logout') {
    const response = NextResponse.json({ ok: true }); response.cookies.delete(SESSION_COOKIE); return response;
  }
  if (action !== 'login' && action !== 'register') return new NextResponse(null, { status: 404 });
  try {
    const result = await backendCall(action, await request.json());
    const { accessToken, tokenType, ...safe } = result;
    const response = NextResponse.json(safe, { headers: { 'Cache-Control': 'no-store' } });
    response.cookies.set(SESSION_COOKIE, accessToken, { httpOnly: true, sameSite: 'lax', path: '/', secure: requestProtocol(request) === 'https', maxAge: result.expiresIn });
    return response;
  } catch (e) {
    const err = e instanceof ApiException ? e : new ApiException(400, 'BAD_REQUEST', 'İstek işlenemedi.');
    return NextResponse.json({ error: { code: err.code, message: err.message } }, { status: err.status });
  }
}
