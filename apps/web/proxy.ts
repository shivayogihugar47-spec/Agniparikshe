import { NextResponse, type NextRequest } from 'next/server';
import { auth, isAuthConfigured } from '@/auth';

function getSafeNext(raw: string): string {
  if (!raw.startsWith('/') || raw.startsWith('//') || raw.includes(':')) {
    return '/dashboard';
  }
  return raw;
}

function redirectToLogin(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const safeNext = getSafeNext(`${pathname}${search}`);
  const loginUrl = new URL('/login', request.url);
  loginUrl.searchParams.set('next', safeNext);
  return NextResponse.redirect(loginUrl);
}

export async function proxy(request: NextRequest) {
  if (!isAuthConfigured()) {
    return redirectToLogin(request);
  }

  try {
    const session = await auth();
    if (!session || !session.username) {
      return redirectToLogin(request);
    }
  } catch {
    return redirectToLogin(request);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/dashboard/:path*', '/scan/:path*', '/repos/:path*'],
};
