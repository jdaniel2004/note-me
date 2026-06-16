import Constants from 'expo-constants';

const API_PORT = 3001;

/**
 * Resolve the backend URL.
 *
 * On a physical device, `localhost` points at the phone itself — not the dev
 * machine. Metro tells us the dev machine's LAN IP via `hostUri`
 * (e.g. "192.168.1.14:8081"), so we reuse that host with the API port. This
 * works on any Wi-Fi network without hardcoding an IP. Falls back to the
 * configured `extra.apiUrl` (useful for web / production builds).
 */
function resolveApiUrl(): string {
  const hostUri =
    Constants.expoConfig?.hostUri ??
    (Constants as { expoGoConfig?: { debuggerHost?: string } }).expoGoConfig
      ?.debuggerHost;
  const host = hostUri?.split(':')[0];
  if (host && host !== 'localhost' && host !== '127.0.0.1') {
    return `http://${host}:${API_PORT}`;
  }
  return (
    (Constants.expoConfig?.extra?.apiUrl as string | undefined) ??
    `http://localhost:${API_PORT}`
  );
}

export const API_URL = resolveApiUrl();

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

// Called when an authenticated request is rejected (expired/invalid token).
let unauthorizedHandler: (() => void) | null = null;
export function setUnauthorizedHandler(fn: (() => void) | null): void {
  unauthorizedHandler = fn;
}

/** Minimal typed fetch wrapper that injects the bearer token. */
export async function apiFetch<T>(
  path: string,
  opts: { method?: string; body?: unknown; token?: string | null } = {},
): Promise<T> {
  const res = await fetch(`${API_URL}/api${path}`, {
    method: opts.method ?? 'GET',
    headers: {
      'content-type': 'application/json',
      ...(opts.token ? { authorization: `Bearer ${opts.token}` } : {}),
    },
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  if (!res.ok) {
    // An authenticated request rejected with 401 means the session expired.
    if (res.status === 401 && opts.token) unauthorizedHandler?.();
    const message =
      (data && (data.message || data.error)) || `Request failed (${res.status})`;
    throw new ApiError(res.status, Array.isArray(message) ? 'Validation error' : message);
  }
  return data as T;
}
