interface RateEntry {
  count: number;
  resetAt: number;
}

const globalForRateLimit = globalThis as unknown as {
  rateLimits?: Map<string, RateEntry>;
  lastRateCleanup?: number;
};

const rateMap = globalForRateLimit.rateLimits ?? new Map<string, RateEntry>();
if (process.env.NODE_ENV !== "production") {
  globalForRateLimit.rateLimits = rateMap;
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

export function checkRateLimit(
  key: string,
  maxRequests = 20,
  windowMs = 60_000
): RateLimitResult {
  const now = Date.now();

  // Periodic sweep of expired keys to bound memory under high load
  if (
    !globalForRateLimit.lastRateCleanup ||
    now - globalForRateLimit.lastRateCleanup > 60_000
  ) {
    for (const [k, entry] of rateMap.entries()) {
      if (entry.resetAt <= now) rateMap.delete(k);
    }
    globalForRateLimit.lastRateCleanup = now;
  }

  const existing = rateMap.get(key);

  if (!existing || existing.resetAt <= now) {
    rateMap.set(key, { count: 1, resetAt: now + windowMs });
    return {
      allowed: true,
      remaining: maxRequests - 1,
      retryAfterSeconds: Math.ceil(windowMs / 1000),
    };
  }

  if (existing.count >= maxRequests) {
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
    };
  }

  existing.count += 1;
  return {
    allowed: true,
    remaining: Math.max(0, maxRequests - existing.count),
    retryAfterSeconds: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
  };
}

export function getClientIp(req: Request): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) {
    return forwarded.split(",")[0]?.trim() || "unknown";
  }
  return req.headers.get("x-real-ip") || "127.0.0.1";
}
