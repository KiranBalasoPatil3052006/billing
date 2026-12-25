/**
 * In-Memory Rate Limiter
 *
 * PRODUCTION NOTE: This rate limiter uses an in-memory Map. On Vercel serverless,
 * each function invocation may run in a separate container instance, meaning:
 *   - Rate limits are enforced per-instance, not globally across all instances
 *   - Cold starts reset all rate limit counters
 *   - This provides basic protection against rapid-fire abuse from a single client
 *     hitting the same instance, but cannot guarantee global rate enforcement
 *
 * TODO: For stricter production rate limiting, migrate to a distributed store
 * such as Vercel KV (Redis) or Upstash Redis. Do NOT use the Neon database for
 * rate limiting — the additional query latency on every request would degrade
 * performance and negate the benefit of serverless HTTP connection pooling.
 *
 * The current implementation is safe for production use as a best-effort
 * per-instance rate limiter. It will catch the majority of abuse patterns
 * since Vercel tends to reuse warm instances for sequential requests.
 */

interface RateLimitRecord {
  count: number;
  resetAt: number;
}

const rateLimitMap = new Map<string, RateLimitRecord>();

// Cleanup stale records periodically (safe in serverless — timer runs while instance is warm)
if (typeof globalThis !== 'undefined') {
  setInterval(() => {
    const now = Date.now();
    for (const [key, record] of rateLimitMap.entries()) {
      if (now >= record.resetAt) {
        rateLimitMap.delete(key);
      }
    }
  }, 60000);
}

export function checkRateLimit(
  key: string,
  limit: number = 60,
  windowMs: number = 60000
): { allowed: boolean; remaining: number; resetMs: number } {
  const now = Date.now();
  const record = rateLimitMap.get(key);

  if (!record || now >= record.resetAt) {
    rateLimitMap.set(key, {
      count: 1,
      resetAt: now + windowMs,
    });
    return {
      allowed: true,
      remaining: limit - 1,
      resetMs: windowMs,
    };
  }

  if (record.count >= limit) {
    return {
      allowed: false,
      remaining: 0,
      resetMs: record.resetAt - now,
    };
  }

  record.count += 1;
  return {
    allowed: true,
    remaining: limit - record.count,
    resetMs: record.resetAt - now,
  };
}

export function clearRateLimitMapForTesting() {
  rateLimitMap.clear();
}
