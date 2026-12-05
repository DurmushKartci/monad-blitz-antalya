import { NextRequest, NextResponse } from 'next/server';
/** Protect account, panel and consumption point routes before rendering. */
export function middleware(request: NextRequest) {
  if (!/^\/(hesabim|panel|baglanti)(\/|$)/.test(request.nextUrl.pathname) || request.cookies.has('gp_session')) return NextResponse.next();
  const login = new URL('/giris', request.url);
  login.searchParams.set('next', request.nextUrl.pathname + request.nextUrl.search);
  return NextResponse.redirect(login);
}

export const config = { matcher: ['/hesabim/:path*', '/panel/:path*', '/baglanti/:path*'] };
