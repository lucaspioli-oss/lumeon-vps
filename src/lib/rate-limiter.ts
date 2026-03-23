// In-memory sliding window rate limiter
// Tracks requests per key (userId, IP, etc.) within a time window

interface RateLimitEntry {
  timestamps: number[];
}

const stores = new Map<string, Map<string, RateLimitEntry>>();

function getStore(name: string): Map<string, RateLimitEntry> {
  let store = stores.get(name);
  if (!store) {
    store = new Map();
    stores.set(name, store);
  }
  return store;
}

// Periodic cleanup of expired entries (every 5 min)
setInterval(() => {
  const now = Date.now();
  for (const [, store] of stores) {
    for (const [key, entry] of store) {
      entry.timestamps = entry.timestamps.filter((t) => now - t < 300_000);
      if (entry.timestamps.length === 0) store.delete(key);
    }
  }
}, 300_000);

/**
 * Check if a request is allowed under the rate limit.
 * @param name - Limiter name (e.g., "voice", "whatsapp")
 * @param key - Unique key (e.g., userId)
 * @param maxRequests - Max requests allowed in the window
 * @param windowMs - Time window in milliseconds
 * @returns { allowed: boolean, retryAfterMs: number }
 */
export function checkRateLimit(
  name: string,
  key: string,
  maxRequests: number,
  windowMs: number
): { allowed: boolean; retryAfterMs: number } {
  const store = getStore(name);
  const now = Date.now();

  let entry = store.get(key);
  if (!entry) {
    entry = { timestamps: [] };
    store.set(key, entry);
  }

  // Remove expired timestamps
  entry.timestamps = entry.timestamps.filter((t) => now - t < windowMs);

  if (entry.timestamps.length >= maxRequests) {
    const oldestInWindow = entry.timestamps[0];
    const retryAfterMs = oldestInWindow + windowMs - now;
    return { allowed: false, retryAfterMs };
  }

  entry.timestamps.push(now);
  return { allowed: true, retryAfterMs: 0 };
}

/**
 * Get current count for a key within its window
 */
export function getRateLimitCount(name: string, key: string, windowMs: number): number {
  const store = getStore(name);
  const entry = store.get(key);
  if (!entry) return 0;
  const now = Date.now();
  return entry.timestamps.filter((t) => now - t < windowMs).length;
}

/**
 * Simple mutex for preventing concurrent execution of async functions.
 * Used for cron jobs to prevent overlapping runs.
 */
export class AsyncMutex {
  private locked = false;
  private queue: (() => void)[] = [];

  async acquire(): Promise<() => void> {
    if (!this.locked) {
      this.locked = true;
      return () => this.release();
    }
    return new Promise((resolve) => {
      this.queue.push(() => {
        this.locked = true;
        resolve(() => this.release());
      });
    });
  }

  private release() {
    if (this.queue.length > 0) {
      const next = this.queue.shift()!;
      next();
    } else {
      this.locked = false;
    }
  }

  get isLocked() {
    return this.locked;
  }

  /**
   * Run a function with the mutex held. If already locked, skip (don't queue).
   * Ideal for cron jobs where we don't want to queue up missed runs.
   */
  async runExclusive<T>(fn: () => Promise<T>): Promise<T | null> {
    if (this.locked) {
      return null; // Skip if already running
    }
    this.locked = true;
    try {
      return await fn();
    } finally {
      this.release();
    }
  }
}
