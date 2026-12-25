import { describe, it, expect, beforeEach } from 'vitest';
import { checkRateLimit, clearRateLimitMapForTesting } from '../lib/rate-limit';

describe('Rate Limit Utility', () => {
  const key = 'test_admin_user_patch';
  const limit = 2;
  const windowMs = 1000; // 1 second window

  beforeEach(() => {
    clearRateLimitMapForTesting();
  });

  it('allows requests within the limit', () => {
    const first = checkRateLimit(key, limit, windowMs);
    expect(first.allowed).toBe(true);
    expect(first.remaining).toBe(limit - 1);

    const second = checkRateLimit(key, limit, windowMs);
    expect(second.allowed).toBe(true);
    expect(second.remaining).toBe(0);
  });

  it('blocks requests exceeding the limit', () => {
    checkRateLimit(key, limit, windowMs);
    checkRateLimit(key, limit, windowMs);
    const third = checkRateLimit(key, limit, windowMs);
    expect(third.allowed).toBe(false);
    expect(third.remaining).toBe(0);
    expect(third.resetMs).toBeGreaterThan(0);
  });
});
