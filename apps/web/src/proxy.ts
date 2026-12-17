import { type NextRequest, NextResponse } from 'next/server';

const ACCESS_COOKIE = 'access_token';
const REFRESH_COOKIE = 'refresh_token';

function getApiInternalUrl(): string {
  return process.env.API_INTERNAL_URL ?? 'http://localhost:4000';
}

function isProtectedPath(pathname: string): boolean {
  return (
    pathname === '/tasks' ||
    pathname.startsWith('/tasks/') ||
    pathname === '/admin' ||
    pathname.startsWith('/admin/')
  );
}

function isPublicAuthPath(pathname: string): boolean {
  return pathname === '/login' || pathname === '/register';
}

function extractCookiePairsFromSetCookie(setCookieHeaders: string[]): Map<string, string> {
  const pairs = new Map<string, string>();
  for (const header of setCookieHeaders) {
    const firstSegment = header.split(';')[0]?.trim();
    if (!firstSegment) {
      continue;
    }
    const separatorIdx = firstSegment.indexOf('=');
    if (separatorIdx <= 0) {
      continue;
    }
    const name = firstSegment.slice(0, separatorIdx).trim();
    const value = firstSegment.slice(separatorIdx + 1).trim();
    pairs.set(name, value);
  }
  return pairs;
}

function mergeRequestCookieHeader(
  existingCookieHeader: string | null,
  updatedPairs: Map<string, string>,
): string {
  const cookieMap = new Map<string, string>();

  if (existingCookieHeader) {
    for (const part of existingCookieHeader.split(';')) {
      const trimmed = part.trim();
      if (!trimmed) {
        continue;
      }
      const eq = trimmed.indexOf('=');
      if (eq <= 0) {
        continue;
      }
      cookieMap.set(trimmed.slice(0, eq).trim(), trimmed.slice(eq + 1).trim());
    }
  }

  for (const [name, value] of updatedPairs.entries()) {
    if (value.length === 0) {
      cookieMap.delete(name);
    } else {
      cookieMap.set(name, value);
    }
  }

  return Array.from(cookieMap.entries())
    .map(([name, value]) => `${name}=${value}`)
    .join('; ');
}

function decodeBase64Url(segment: string): Uint8Array | null {
  try {
    const normalized = segment.replace(/-/g, '+').replace(/_/g, '/');
    const padded = normalized.padEnd(
      normalized.length + ((4 - (normalized.length % 4)) % 4),
      '=',
    );
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  } catch {
    return null;
  }
}

async function isValidAccessToken(token: string | undefined): Promise<boolean> {
  if (!token) {
    return false;
  }
  const parts = token.split('.');
  if (parts.length !== 3) {
    return false;
  }

  const [headerB64, payloadB64, sigB64] = parts;
  const payloadBytes = decodeBase64Url(payloadB64);
  if (!payloadBytes) {
    return false;
  }

  let payload: { sub?: unknown; exp?: unknown };
  try {
    payload = JSON.parse(new TextDecoder().decode(payloadBytes)) as {
      sub?: unknown;
      exp?: unknown;
    };
  } catch {
    return false;
  }

  if (typeof payload.sub !== 'string' || typeof payload.exp !== 'number') {
    return false;
  }
  if (payload.exp * 1000 <= Date.now()) {
    return false;
  }

  const secret = process.env.JWT_ACCESS_SECRET;
  if (!secret) {
    return true;
  }

  const sigBytes = decodeBase64Url(sigB64);
  if (!sigBytes) {
    return false;
  }

  try {
    const encoder = new TextEncoder();
    const key = await crypto.subtle.importKey(
      'raw',
      encoder.encode(secret),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['verify'],
    );
    return await crypto.subtle.verify(
      'HMAC',
      key,
      sigBytes as BufferSource,
      encoder.encode(`${headerB64}.${payloadB64}`),
    );
  } catch {
    return false;
  }
}

function clearAuthCookiesOnResponse(response: NextResponse): NextResponse {
  response.cookies.delete(ACCESS_COOKIE);
  response.cookies.delete(REFRESH_COOKIE);
  return response;
}

export async function proxy(request: NextRequest): Promise<NextResponse> {
  const { pathname, searchParams } = request.nextUrl;
  const rawAccessToken = request.cookies.get(ACCESS_COOKIE)?.value;
  const refreshToken = request.cookies.get(REFRESH_COOKIE)?.value;
  const hasValidAccess = await isValidAccessToken(rawAccessToken);
  const isReauth = searchParams.has('reauth');

  if (pathname === '/') {
    const target = hasValidAccess || refreshToken ? '/tasks' : '/login';
    return NextResponse.redirect(new URL(target, request.url));
  }

  if (isPublicAuthPath(pathname)) {
    if (isReauth) {
      return clearAuthCookiesOnResponse(NextResponse.next());
    }
    if (hasValidAccess) {
      return NextResponse.redirect(new URL('/tasks', request.url));
    }
    return NextResponse.next();
  }

  if (isProtectedPath(pathname)) {
    if (!hasValidAccess && !refreshToken) {
      return clearAuthCookiesOnResponse(
        NextResponse.redirect(new URL('/login', request.url)),
      );
    }

    if (!hasValidAccess && refreshToken) {
      try {
        const refreshRes = await fetch(`${getApiInternalUrl()}/api/v1/auth/refresh`, {
          method: 'POST',
          headers: {
            cookie: request.headers.get('cookie') ?? '',
          },
          cache: 'no-store',
        });

        if (refreshRes.ok) {
          const setCookies = refreshRes.headers.getSetCookie();
          const updatedPairs = extractCookiePairsFromSetCookie(setCookies);
          const mergedCookieHeader = mergeRequestCookieHeader(
            request.headers.get('cookie'),
            updatedPairs,
          );

          const requestHeaders = new Headers(request.headers);
          requestHeaders.set('cookie', mergedCookieHeader);

          const response = NextResponse.next({
            request: {
              headers: requestHeaders,
            },
          });

          for (const setCookie of setCookies) {
            response.headers.append('set-cookie', setCookie);
          }

          return response;
        }
      } catch {
        // Fall through to clean redirect when API is unreachable or rejects refresh.
      }

      return clearAuthCookiesOnResponse(
        NextResponse.redirect(new URL('/login', request.url)),
      );
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/((?!api|_next/static|_next/image|favicon.ico).*)'],
};
