import { useCallback, useEffect, useState } from 'react';
import { readJson, writeJson } from './storage';

const PREFIX = 'noteme.cache.';

/**
 * Imperative read-through cache: fetch from network and cache it; if the network
 * fails, fall back to the last cached value. Throws only if there's no cache.
 */
export async function cachedGet<T>(key: string, fetcher: () => Promise<T>): Promise<T> {
  const cacheKey = PREFIX + key;
  try {
    const fresh = await fetcher();
    await writeJson(cacheKey, fresh);
    return fresh;
  } catch (e) {
    const cached = await readJson<T>(cacheKey);
    if (cached !== null) return cached;
    throw e;
  }
}

export interface CachedResource<T> {
  data: T | null;
  loading: boolean;
  /** True when showing cached data because the network fetch failed (offline). */
  stale: boolean;
  refresh: () => Promise<void>;
}

/**
 * Read-through cache: returns persisted data immediately (works offline), then
 * revalidates from the network and updates the cache. If the network fetch
 * fails, the cached data is kept and `stale` is set.
 */
export function useCached<T>(
  key: string,
  fetcher: () => Promise<T>,
  enabled = true,
): CachedResource<T> {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [stale, setStale] = useState(false);
  const cacheKey = PREFIX + key;

  const refresh = useCallback(async () => {
    try {
      const fresh = await fetcher();
      setData(fresh);
      setStale(false);
      await writeJson(cacheKey, fresh);
    } catch {
      setStale(true); // keep whatever cache we already showed
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cacheKey]);

  useEffect(() => {
    if (!enabled) return;
    let active = true;
    (async () => {
      const cached = await readJson<T>(cacheKey);
      if (active && cached !== null) {
        setData(cached);
        setLoading(false);
      }
      if (active) await refresh();
    })();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cacheKey, enabled]);

  return { data, loading, stale, refresh };
}
