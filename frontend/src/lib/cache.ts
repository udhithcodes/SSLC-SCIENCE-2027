interface CacheEntry<T> {
  data: T;
  timestamp: number;
}

const memoryCache = new Map<string, CacheEntry<unknown>>();
const DEFAULT_MAX_AGE_MS = 5 * 60 * 1000; // 5 minutes

export function getCached<T>(key: string, maxAgeMs: number = DEFAULT_MAX_AGE_MS): T | null {
  const entry = memoryCache.get(key);
  if (!entry) return null;
  if (Date.now() - entry.timestamp > maxAgeMs) {
    return null;
  }
  return entry.data as T;
}

export function getStaleCached<T>(key: string): { data: T; isFresh: boolean } | null {
  const entry = memoryCache.get(key);
  if (!entry) return null;
  return {
    data: entry.data as T,
    isFresh: Date.now() - entry.timestamp < 30_000,
  };
}

export function setCached<T>(key: string, data: T): void {
  memoryCache.set(key, { data, timestamp: Date.now() });
}

export function invalidateCache(prefix?: string): void {
  if (!prefix) {
    memoryCache.clear();
    return;
  }
  for (const key of memoryCache.keys()) {
    if (key.startsWith(prefix)) {
      memoryCache.delete(key);
    }
  }
}

export function clearAppCache(): void {
  memoryCache.clear();
  try {
    sessionStorage.removeItem('sslc_subjects_cache');
    sessionStorage.removeItem('sslc_profile_cache');
  } catch {
    // ignore
  }
}
