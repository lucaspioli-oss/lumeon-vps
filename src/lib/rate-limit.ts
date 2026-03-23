/**
 * In-memory rate limiter (sliding window counter).
 * Sufficient for single-instance VPS. State lost on restart is acceptable.
 */

interface RateLimitEntry {
  count: number;
  resetAt: number;
}

const store = new Map<string, RateLimitEntry>();

// Auto-cleanup expired entries every 5 minutes
setInterval(() => {
  const now = Date.now();
  for (const [key, entry] of store) {
    if (now > entry.resetAt) store.delete(key);
  }
}, 5 * 60 * 1000);

/**
 * Check rate limit for a given key.
 * @param key   Unique identifier (e.g. "login:192.168.1.1", "otp-send:userId")
 * @param limit Max requests allowed in the window
 * @param windowMs Time window in milliseconds
 * @returns { success, remaining, retryAfterMs }
 */
export function rateLimit(
  key: string,
  limit: number,
  windowMs: number
): { success: boolean; remaining: number; retryAfterMs: number } {
  const now = Date.now();
  const entry = store.get(key);

  // Window expired or first request — reset
  if (!entry || now > entry.resetAt) {
    store.set(key, { count: 1, resetAt: now + windowMs });
    return { success: true, remaining: limit - 1, retryAfterMs: 0 };
  }

  // Within window
  if (entry.count < limit) {
    entry.count++;
    return { success: true, remaining: limit - entry.count, retryAfterMs: 0 };
  }

  // Rate limited
  return {
    success: false,
    remaining: 0,
    retryAfterMs: entry.resetAt - now,
  };
}

/**
 * Get IP address from request headers (behind Nginx reverse proxy).
 */
export function getClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim();
  const real = request.headers.get("x-real-ip");
  if (real) return real.trim();
  return "unknown";
}
