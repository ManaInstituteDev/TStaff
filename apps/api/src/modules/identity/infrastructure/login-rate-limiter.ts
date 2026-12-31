import { Injectable } from "@nestjs/common";

interface AttemptBucket {
  count: number;
  resetAt: number;
}

export interface RateLimitCheckResult {
  allowed: boolean;
  retryAfterSeconds: number;
}

const WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const MAX_ATTEMPTS_PER_IP = 20;
const MAX_FAILURES_PER_PHONE = 5;
const MAX_BUCKETS = 10_000;

/**
 * In-memory sliding-window rate limiter for authentication attempts (H-6).
 * For multi-instance production deployments, replace the backing Map with Redis.
 */
@Injectable()
export class LoginRateLimiter {
  private readonly ipBuckets = new Map<string, AttemptBucket>();
  private readonly phoneBuckets = new Map<string, AttemptBucket>();

  check(ip: string, phoneNumber: string, now = Date.now()): RateLimitCheckResult {
    this.pruneExpired(this.ipBuckets, now);
    this.pruneExpired(this.phoneBuckets, now);

    const ipKey = this.normalizeKey(ip || "unknown");
    const phoneKey = this.normalizeKey(phoneNumber || "unknown");

    const ipResult = this.evaluate(this.ipBuckets, ipKey, MAX_ATTEMPTS_PER_IP, now);
    if (!ipResult.allowed) return ipResult;

    return this.evaluate(this.phoneBuckets, phoneKey, MAX_FAILURES_PER_PHONE, now);
  }

  recordAttempt(ip: string, now = Date.now()): void {
    const ipKey = this.normalizeKey(ip || "unknown");
    this.increment(this.ipBuckets, ipKey, now);
  }

  recordFailure(phoneNumber: string, now = Date.now()): void {
    const phoneKey = this.normalizeKey(phoneNumber || "unknown");
    this.increment(this.phoneBuckets, phoneKey, now);
  }

  resetPhone(phoneNumber: string): void {
    this.phoneBuckets.delete(this.normalizeKey(phoneNumber || "unknown"));
  }

  private normalizeKey(value: string): string {
    return value.trim().toLowerCase().slice(0, 128);
  }

  private evaluate(
    store: Map<string, AttemptBucket>,
    key: string,
    limit: number,
    now: number,
  ): RateLimitCheckResult {
    const bucket = store.get(key);
    if (!bucket || bucket.resetAt <= now) {
      return { allowed: true, retryAfterSeconds: 0 };
    }
    if (bucket.count >= limit) {
      return {
        allowed: false,
        retryAfterSeconds: Math.max(1, Math.ceil((bucket.resetAt - now) / 1000)),
      };
    }
    return { allowed: true, retryAfterSeconds: 0 };
  }

  private increment(store: Map<string, AttemptBucket>, key: string, now: number): void {
    const current = store.get(key);
    if (!current || current.resetAt <= now) {
      if (store.size >= MAX_BUCKETS) {
        const oldestKey = store.keys().next().value;
        if (oldestKey !== undefined) store.delete(oldestKey);
      }
      store.set(key, { count: 1, resetAt: now + WINDOW_MS });
      return;
    }
    store.set(key, { count: current.count + 1, resetAt: current.resetAt });
  }

  private pruneExpired(store: Map<string, AttemptBucket>, now: number): void {
    if (store.size < 500) return;
    for (const [key, bucket] of store.entries()) {
      if (bucket.resetAt <= now) store.delete(key);
    }
  }
}
