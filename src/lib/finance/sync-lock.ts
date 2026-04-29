import { AsyncMutex } from "@/lib/rate-limiter";

/**
 * Per-key mutex registry. Each Pluggy item gets its own mutex so that
 * a manual /api/pluggy/sync triggered by the user and a webhook arriving
 * at the same time do not run concurrently and produce duplicates / races.
 *
 * Mutexes live in-memory; this is enough because Lumeon is a single-instance
 * deployment (build.sh blue/green). When we scale horizontally we will need
 * a Postgres advisory lock instead.
 */
const registry = new Map<string, AsyncMutex>();

function getMutex(key: string): AsyncMutex {
  let mutex = registry.get(key);
  if (!mutex) {
    mutex = new AsyncMutex();
    registry.set(key, mutex);
  }
  return mutex;
}

/**
 * Run a function holding the lock for `key`. If another call is already
 * running for the same key, this one waits in queue.
 */
export async function withSyncLock<T>(
  key: string,
  fn: () => Promise<T>,
): Promise<T> {
  const mutex = getMutex(`pluggy-item:${key}`);
  const release = await mutex.acquire();
  try {
    return await fn();
  } finally {
    release();
  }
}

/**
 * Try to acquire the lock without blocking. Returns null if busy. Useful
 * for webhook handlers that should drop duplicate events instead of queueing.
 */
export async function tryWithSyncLock<T>(
  key: string,
  fn: () => Promise<T>,
): Promise<T | null> {
  const mutex = getMutex(`pluggy-item:${key}`);
  return mutex.runExclusive(fn);
}

/**
 * Test/visibility helper.
 */
export function isSyncLocked(key: string): boolean {
  return registry.get(`pluggy-item:${key}`)?.isLocked ?? false;
}
