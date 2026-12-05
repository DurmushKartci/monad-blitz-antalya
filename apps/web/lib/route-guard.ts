import { NextRequest, NextResponse } from 'next/server';
/** Integration entrypoint: manager mounts this at apps/web/middleware.ts (outside lane ownership). */
export function middleware(request: NextRequest) {
  if (!/^\/(hesabim|panel|baglanti)(\/|$)/.test(request.nextUrl.pathname) || request.cookies.has('gp_session')) return NextResponse.next();
  const login = new URL('/giris', request.url);
  login.searchParams.set('next', request.nextUrl.pathname + request.nextUrl.search);
  return NextResponse.redirect(login);
}
