const API_BASE = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');
const DEV_TOKEN_KEY = 'sslc_science_dev_token';

let tokenGetter: () => Promise<string | null> = async () => localStorage.getItem(DEV_TOKEN_KEY);
const inFlightGets = new Map<string, Promise<unknown>>();

export function setAuthTokenGetter(fn: () => Promise<string | null>) {
  tokenGetter = fn;
}

export function getStoredDevToken(): string | null {
  return localStorage.getItem(DEV_TOKEN_KEY);
}

export function setStoredDevToken(token: string | null) {
  if (token) {
    localStorage.setItem(DEV_TOKEN_KEY, token);
  } else {
    localStorage.removeItem(DEV_TOKEN_KEY);
  }
}

export function resolveAssetUrl(path?: string | null): string {
  if (!path) return '';
  if (path.startsWith('http://') || path.startsWith('https://')) return path;
  return `${API_BASE}${path.startsWith('/') ? '' : '/'}${path}`;
}

async function performFetch<T>(path: string, options: RequestInit): Promise<T> {
  const token = await tokenGetter();
  const headers = new Headers(options.headers || {});
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  if (!(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(
    () => controller.abort(new Error('Server timed out while waking up. Please try again in a few seconds.')),
    45000,
  );

  try {
    const resp = await fetch(`${API_BASE}${path}`, {
      ...options,
      headers,
      signal: options.signal ?? controller.signal,
    });

    if (!resp.ok) {
      let message = `Request failed (${resp.status})`;
      try {
        const data = await resp.json();
        message = data.detail || data.message || message;
      } catch {
        // ignore parse errors
      }
      throw new Error(message);
    }

    const contentType = resp.headers.get('content-type') || '';
    if (contentType.includes('text/csv')) {
      return (await resp.text()) as unknown as T;
    }
    return (await resp.json()) as T;
  } catch (err: any) {
    if (
      err?.name === 'AbortError' ||
      (typeof err === 'string' && err.toLowerCase().includes('abort')) ||
      (err?.message && err.message.toLowerCase().includes('signal is aborted'))
    ) {
      throw new Error('Connection timed out while the server was warming up. Please click Continue with Google again.');
    }
    throw err;
  } finally {
    clearTimeout(timeoutId);
  }
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const method = (options.method || 'GET').toUpperCase();
  if (method === 'GET' && !options.signal) {
    const existing = inFlightGets.get(path);
    if (existing) {
      return existing as Promise<T>;
    }
    const promise = performFetch<T>(path, options).finally(() => {
      inFlightGets.delete(path);
    });
    inFlightGets.set(path, promise);
    return promise;
  }
  return performFetch<T>(path, options);
}
