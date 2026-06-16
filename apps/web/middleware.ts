import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

const TOKEN = 'noteme_token';

export function middleware(req: NextRequest) {
  const token = req.cookies.get(TOKEN)?.value;
  const { pathname } = req.nextUrl;
  const isLogin = pathname === '/login';

  if (!token && !isLogin) {
    return NextResponse.redirect(new URL('/login', req.url));
  }
  if (token && isLogin) {
    return NextResponse.redirect(new URL('/dashboard', req.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};
