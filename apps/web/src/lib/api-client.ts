export class ApiError extends Error {
  readonly statusCode: number;

  constructor(statusCode: number, message: string) {
    super(message);
    this.name = 'ApiError';
    this.statusCode = statusCode;
  }
}

type ApiFetchOptions = Omit<RequestInit, 'body'> & {
  body?: unknown;
  skipAuthRefresh?: boolean;
};

const AUTH_BYPASS_PATHS = new Set([
  '/auth/login',
  '/auth/register',
  '/auth/refresh',
  '/auth/logout',
]);

let refreshInFlight: Promise<boolean> | null = null;

function extractErrorMessage(payload: unknown, fallback: string): string {
  if (typeof payload === 'object' && payload !== null) {
    const record = payload as Record<string, unknown>;
    if (typeof record.message === 'string' && record.message.length > 0) {
      return record.message;
    }
    if (Array.isArray(record.message) && record.message.length > 0) {
      const joined = record.message
        .filter((item): item is string => typeof item === 'string')
        .join('. ');
      if (joined.length > 0) {
        return joined;
      }
    }
  }
  return fallback;
}

async function performSingleFlightRefresh(): Promise<boolean> {
  if (!refreshInFlight) {
    refreshInFlight = fetch('/api/v1/auth/refresh', {
      method: 'POST',
      credentials: 'include',
    })
      .then((res) => res.ok)
      .catch(() => false)
      .finally(() => {
        refreshInFlight = null;
      });
  }
  return refreshInFlight;
}

function redirectToReauth(): void {
  if (typeof window === 'undefined') {
    return;
  }
  const pathname = window.location.pathname;
  if (pathname === '/login' || pathname === '/register') {
    return;
  }
  window.location.assign('/login?reauth=1');
}

export async function apiFetch<T>(
  path: string,
  options: ApiFetchOptions = {},
): Promise<T> {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const url = `/api/v1${normalizedPath}`;
  const { body, headers: customHeaders, skipAuthRefresh, ...rest } = options;

  const headers = new Headers(customHeaders);
  let serializedBody: BodyInit | undefined;

  if (body !== undefined) {
    if (typeof body === 'string' || body instanceof Blob || body instanceof FormData) {
      serializedBody = body;
    } else {
      headers.set('Content-Type', 'application/json');
      serializedBody = JSON.stringify(body);
    }
  }

  const execute = () =>
    fetch(url, {
      ...rest,
      headers,
      body: serializedBody,
      credentials: 'include',
    });

  let response = await execute();

  const shouldAttemptRefresh =
    response.status === 401 &&
    !skipAuthRefresh &&
    !AUTH_BYPASS_PATHS.has(normalizedPath);

  if (shouldAttemptRefresh) {
    const refreshed = await performSingleFlightRefresh();
    if (refreshed) {
      response = await execute();
    } else {
      redirectToReauth();
    }
  }

  const contentType = response.headers.get('content-type') ?? '';
  const isJson = contentType.includes('application/json');
  const parsedBody: unknown = isJson
    ? await response.json().catch(() => null)
    : await response.text().catch(() => null);

  if (!response.ok) {
    const message = extractErrorMessage(
      parsedBody,
      `Request failed with status ${response.status}`,
    );
    throw new ApiError(response.status, message);
  }

  return parsedBody as T;
}
