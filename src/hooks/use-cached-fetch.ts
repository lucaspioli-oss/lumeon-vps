"use client";

import useSWR, { mutate } from "swr";

/**
 * Wrapper around useSWR for cached API fetching.
 * - Data persists across page navigations (SWRConfig lives in layout)
 * - Deduplicates identical requests within 30s
 * - Serves stale data instantly, revalidates in background
 */
export function useCachedFetch<T>(key: string | null, options?: {
  refreshInterval?: number;
  revalidateOnMount?: boolean;
  keepPreviousData?: boolean;
}) {
  const { data, error, isLoading, isValidating, mutate: boundMutate } = useSWR<T>(
    key,
    {
      ...options,
    }
  );

  return {
    data: data ?? null,
    error,
    isLoading,
    isValidating,
    refresh: () => boundMutate(),
  };
}

/** Invalidate cache for a specific key or pattern */
export function invalidateCache(keyOrPattern: string) {
  mutate(
    (key) => typeof key === "string" && key.startsWith(keyOrPattern),
    undefined,
    { revalidate: true }
  );
}

/** Invalidate multiple cache keys at once */
export function invalidateCaches(...keys: string[]) {
  for (const key of keys) {
    mutate(key, undefined, { revalidate: true });
  }
}

export { mutate };
