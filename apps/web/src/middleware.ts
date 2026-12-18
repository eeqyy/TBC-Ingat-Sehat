import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import {
  getDashboardPathForRole,
  isProtectedRoleRoute,
  isPublicAuthRoute,
} from '@/lib/routing';
import { getSupabaseEnv, hasSupabaseEnv } from '@/lib/supabase/env';

function buildRedirectWithCookies(
  targetUrl: URL,
  sourceResponse: NextResponse,
): NextResponse {
  const redirectResponse = NextResponse.redirect(targetUrl);
  for (const cookie of sourceResponse.cookies.getAll()) {
    redirectResponse.cookies.set(cookie);
  }
  const cacheControl = sourceResponse.headers.get('Cache-Control');
  if (cacheControl) {
    redirectResponse.headers.set('Cache-Control', cacheControl);
  }
  return redirectResponse;
}

/** Enforces unified Supabase session refresh and role-based route protection. */
export async function middleware(request: NextRequest) {
  const pathname = request.nextUrl.pathname;
  const requiredRole = isProtectedRoleRoute(pathname);
  const isAuthPage = isPublicAuthRoute(pathname);

  if (!hasSupabaseEnv()) {
    if (requiredRole !== null) {
      const loginUrl = request.nextUrl.clone();
      loginUrl.pathname = '/login';
      loginUrl.search = '';
      loginUrl.searchParams.set('error', 'env_missing');
      return NextResponse.redirect(loginUrl);
    }
    return NextResponse.next({ request });
  }

  let response = NextResponse.next({ request });
  const { url, anonKey } = getSupabaseEnv();

  const supabase = createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        for (const { name, value } of cookiesToSet) {
          request.cookies.set(name, value);
        }
        response = NextResponse.next({ request });
        for (const { name, value, options } of cookiesToSet) {
          response.cookies.set(name, value, options);
        }
        for (const [key, value] of Object.entries(headers)) {
          response.headers.set(key, value);
        }
      },
    },
  });

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    if (requiredRole !== null) {
      const loginUrl = request.nextUrl.clone();
      loginUrl.pathname = '/login';
      loginUrl.search = '';
      loginUrl.searchParams.set('next', pathname);
      return buildRedirectWithCookies(loginUrl, response);
    }
    return response;
  }

  if (requiredRole === null && !isAuthPage) {
    return response;
  }

  const { data: profile } = await supabase
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .maybeSingle();

  const dashboardPath = getDashboardPathForRole(profile?.role);

  if (!dashboardPath) {
    if (requiredRole !== null) {
      const loginUrl = request.nextUrl.clone();
      loginUrl.pathname = '/login';
      loginUrl.search = '';
      loginUrl.searchParams.set('error', 'profile_unavailable');
      return buildRedirectWithCookies(loginUrl, response);
    }
    return response;
  }

  if (isAuthPage || (requiredRole !== null && profile?.role !== requiredRole)) {
    const redirectUrl = request.nextUrl.clone();
    redirectUrl.pathname = dashboardPath;
    redirectUrl.search = '';
    return buildRedirectWithCookies(redirectUrl, response);
  }

  return response;
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|media/|.*\\.(?:svg|png|jpg|jpeg|gif|webp|wav|mp3|mp4|vtt|ico)$).*)',
  ],
};
