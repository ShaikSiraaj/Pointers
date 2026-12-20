// R4: in-memory sliding-window rate limiter. Returns 429 when a caller exceeds `limit` requests per `windowMs`.
export function createRateLimiter({ limit = 120, windowMs = 60_000, now = () => Date.now() } = {}) {
  const hits = new Map();
  return {
    check(key) {
      const current = now();
      const recent = (hits.get(key) ?? []).filter((time) => current - time < windowMs);
      if (recent.length >= limit) {
        hits.set(key, recent);
        return { allowed: false, remaining: 0, retryAfterSeconds: Math.max(1, Math.ceil((windowMs - (current - recent[0])) / 1000)) };
      }
      recent.push(current);
      hits.set(key, recent);
      if (hits.size > 5000) for (const [k, times] of hits) if (!times.some((time) => current - time < windowMs)) hits.delete(k);
      return { allowed: true, remaining: limit - recent.length, retryAfterSeconds: 0 };
    },
  };
}

export const apiLimiter = createRateLimiter({ limit: Number(process.env.API_RATE_LIMIT || 120), windowMs: 60_000 });
