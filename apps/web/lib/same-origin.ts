import { NextRequest, NextResponse } from 'next/server';

function first(value: string | null): string | undefined {
  return value?.split(',')[0]?.trim() || undefined;
}

/** Requires the trusted ingress to overwrite forwarded headers. */
export function requestProtocol(request: NextRequest): string {
  return first(request.headers.get('x-forwarded-proto')) ?? request.nextUrl.protocol.replace(/:$/, '');
}

export function checkSameOrigin(request: NextRequest): NextResponse | null {
  if (request.headers.get('sec-fetch-site') === 'cross-site') return new NextResponse(null, { status: 403 });
  const origin = request.headers.get('origin');
  const host = first(request.headers.get('x-forwarded-host')) ?? request.headers.get('host');
  const expected = host ? `${requestProtocol(request)}://${host}` : undefined;
  const allowed = (process.env.APP_ORIGIN ?? '').split(',').map(value => value.trim()).filter(Boolean);
  if (origin && origin !== expected && !allowed.includes(origin)) return new NextResponse(null, { status: 403 });
  return null;
}
