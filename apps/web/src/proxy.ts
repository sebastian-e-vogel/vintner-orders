import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { SESSION_COOKIE } from '@/lib/session';

// Optimistic check only (no API call): the API decides whether the session is valid.
// /login is excluded so a stale cookie cannot loop: the login page asks the API and sends signed-in users to /.
export function proxy(request: NextRequest) {
  if (request.cookies.has(SESSION_COOKIE)) return NextResponse.next();
  // JSON, not a redirect: a fetch caller would get the login page's HTML instead of a 401.
  if (request.nextUrl.pathname.startsWith('/api/')) {
    return NextResponse.json({ error: 'Not signed in.' }, { status: 401 });
  }
  return NextResponse.redirect(new URL('/login', request.url));
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon\\.ico|login(?:/|$)).*)'],
};
