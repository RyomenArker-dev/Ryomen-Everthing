/**
 * Fixed-window rate limiter kept in process memory. On serverless platforms
 * each instance has its own window, so this is a first line of defence;
 * Supabase Auth and Vercel's firewall add their own limits. Swap in a shared
 * store (e.g. Redis) by implementing the same `check` signature.
 */
interface Bucket {
  count: number;
  resetAt: number;
}
const buckets = new Map<string, Bucket>();

export interface RateLimitResult {
  ok: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

export function rateLimit(key: string, limit: number, windowMs: number, now = Date.now()): RateLimitResult {
  if (buckets.size > 10_000) {
    for (const [k, b] of buckets) if (b.resetAt <= now) buckets.delete(k);
  }
  const bucket = buckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return { ok: true, remaining: limit - 1, retryAfterSeconds: 0 };
  }
  bucket.count++;
  const ok = bucket.count <= limit;
  return { ok, remaining: Math.max(0, limit - bucket.count), retryAfterSeconds: ok ? 0 : Math.ceil((bucket.resetAt - now) / 1000) };
}

export function resetRateLimits() {
  buckets.clear();
}

export const LIMITS = {
  auth: { limit: 10, windowMs: 10 * 60_000 },
  search: { limit: 60, windowMs: 60_000 },
  mutation: { limit: 120, windowMs: 60_000 },
  otp: { limit: 5, windowMs: 60 * 60_000 },
  webhook: { limit: 600, windowMs: 60_000 },
  ingest: { limit: 300, windowMs: 60_000 },
} as const;
