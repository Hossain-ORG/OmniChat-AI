import { env } from "@/lib/env";
import { prisma } from "@/lib/prisma";

export interface RateLimitResult {
  allowed: boolean;
  retryAfterSeconds: number;
}

export interface RateLimitOptions {
  /**
   * Keep the counter in this process only. Use for cheap, high-frequency, low-stakes checks
   * (e.g. widget polling) where a shared-store round trip per request is not worth it.
   */
  local?: boolean;
}

// ---------------------------------------------------------------------------
// In-memory store (per process): used for `local` checks and as the emergency fallback
// ---------------------------------------------------------------------------

const buckets = new Map<string, { count: number; resetAt: number }>();

export function memoryRateLimit(key: string, limit: number, windowMs: number, now = Date.now()): RateLimitResult {
  const bucket = buckets.get(key);

  if (!bucket || bucket.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    if (buckets.size > 10_000) {
      for (const [k, b] of buckets) if (b.resetAt <= now) buckets.delete(k);
    }
    return { allowed: 1 <= limit, retryAfterSeconds: 1 <= limit ? 0 : Math.ceil(windowMs / 1000) };
  }

  bucket.count += 1;
  return decide(bucket.count, bucket.resetAt, limit, now);
}

function decide(count: number, resetAtMs: number, limit: number, now: number): RateLimitResult {
  if (count > limit) {
    return { allowed: false, retryAfterSeconds: Math.max(1, Math.ceil((resetAtMs - now) / 1000)) };
  }
  return { allowed: true, retryAfterSeconds: 0 };
}

// ---------------------------------------------------------------------------
// Shared stores: Upstash Redis (REST) when configured, otherwise Postgres
// ---------------------------------------------------------------------------

async function upstashHit(key: string, windowMs: number): Promise<{ count: number; resetAt: number }> {
  const res = await fetch(`${env.upstashRedisUrl}/multi-exec`, {
    method: "POST",
    headers: { Authorization: `Bearer ${env.upstashRedisToken}`, "Content-Type": "application/json" },
    body: JSON.stringify([
      ["INCR", `rl:${key}`],
      ["PEXPIRE", `rl:${key}`, String(windowMs), "NX"],
      ["PTTL", `rl:${key}`],
    ]),
    cache: "no-store",
    signal: AbortSignal.timeout(1500),
  });
  if (!res.ok) throw new Error(`Upstash responded ${res.status}`);
  const data = (await res.json()) as Array<{ result?: unknown; error?: string }>;
  const count = Number(data[0]?.result);
  const ttl = Number(data[2]?.result);
  if (!Number.isFinite(count)) throw new Error(`Upstash error: ${data[0]?.error ?? "bad response"}`);
  return { count, resetAt: Date.now() + (Number.isFinite(ttl) && ttl > 0 ? ttl : windowMs) };
}

async function postgresHit(key: string, windowMs: number, now: number): Promise<{ count: number; resetAt: number }> {
  const nowDate = new Date(now);
  const resetDate = new Date(now + windowMs);
  // One atomic statement: start a new window when the old one has expired, otherwise increment.
  const rows = await prisma.$queryRaw<Array<{ count: number; resetAt: Date }>>`
    INSERT INTO "RateLimitBucket" ("key", "count", "resetAt")
    VALUES (${key}, 1, ${resetDate})
    ON CONFLICT ("key") DO UPDATE SET
      "count" = CASE WHEN "RateLimitBucket"."resetAt" <= ${nowDate} THEN 1 ELSE "RateLimitBucket"."count" + 1 END,
      "resetAt" = CASE WHEN "RateLimitBucket"."resetAt" <= ${nowDate} THEN EXCLUDED."resetAt" ELSE "RateLimitBucket"."resetAt" END
    RETURNING "count", "resetAt"`;
  const row = rows[0];
  if (!row) throw new Error("Rate limit upsert returned no row");

  // Prune expired rows now and then so the table stays small.
  if (Math.random() < 0.01) {
    void prisma.$executeRaw`DELETE FROM "RateLimitBucket" WHERE "resetAt" < ${nowDate}`.catch(() => undefined);
  }
  return { count: Number(row.count), resetAt: new Date(row.resetAt).getTime() };
}

let warnedFallback = false;

/**
 * Fixed-window rate limiter shared across all server instances (Upstash Redis if configured,
 * otherwise Postgres). If the shared store is unreachable it degrades to a per-process limit
 * instead of failing the request.
 */
export async function rateLimit(
  key: string,
  limit: number,
  windowMs: number,
  options: RateLimitOptions = {},
): Promise<RateLimitResult> {
  const now = Date.now();
  if (options.local) return memoryRateLimit(key, limit, windowMs, now);

  try {
    const hit =
      env.upstashRedisUrl && env.upstashRedisToken ? await upstashHit(key, windowMs) : await postgresHit(key, windowMs, now);
    return decide(hit.count, hit.resetAt, limit, now);
  } catch (error) {
    if (!warnedFallback) {
      warnedFallback = true;
      console.error("[rate-limit] Shared store unavailable, using per-process limits:", error);
    }
    return memoryRateLimit(key, limit, windowMs, now);
  }
}

/** Best-effort client IP. Prefers the proxy-set x-real-ip over the client-controllable x-forwarded-for. */
export function clientIp(headers: Headers): string {
  return (
    headers.get("x-real-ip")?.trim() ||
    headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "unknown"
  );
}
