/**
 * Rate Limit Middleware
 *
 * Limits the number of requests per user/chat within a time window.
 */

import type { ContextMiddleware, RateLimitMiddlewareConfig, RateLimitInfo } from "./types.js";
import type { BaseContext, ExtendedContext } from "../context/types.js";

/**
 * In-memory rate limit store
 */
class RateLimitStore {
  private hits = new Map<string, { count: number; resetTime: number }>();

  /**
   * Check and increment rate limit
   */
  check(key: string, maxRequests: number, windowMs: number): RateLimitInfo {
    const now = Date.now();
    const record = this.hits.get(key);

    if (!record || now > record.resetTime) {
      // New window
      const resetTime = now + windowMs;
      this.hits.set(key, { count: 1, resetTime });
      return {
        total: 1,
        remaining: maxRequests - 1,
        resetTime,
        isLimited: false,
      };
    }

    // Existing window
    record.count++;
    const isLimited = record.count > maxRequests;

    return {
      total: record.count,
      remaining: Math.max(0, maxRequests - record.count),
      resetTime: record.resetTime,
      isLimited,
      retryAfter: isLimited ? Math.ceil((record.resetTime - now) / 1000) : undefined,
    };
  }

  /**
   * Reset rate limit for a key
   */
  reset(key: string): void {
    this.hits.delete(key);
  }

  /**
   * Clean up expired entries
   */
  cleanup(): void {
    const now = Date.now();
    for (const [key, record] of this.hits.entries()) {
      if (now > record.resetTime) {
        this.hits.delete(key);
      }
    }
  }
}

// Global store instance
const globalStore = new RateLimitStore();

// Cleanup interval (every 5 minutes)
setInterval(() => globalStore.cleanup(), 5 * 60 * 1000);

/**
 * Create rate limit middleware
 */
export function createRateLimitMiddleware(config: RateLimitMiddlewareConfig): ContextMiddleware {
  const {
    enabled = true,
    maxRequests,
    windowMs,
    keyGenerator,
    errorMessage = "Too many requests, please try again later.",
    onLimitExceeded,
    skip,
  } = config;

  if (!enabled) {
    return async (_ctx, next) => next();
  }

  // Default key generator: user ID
  const getKey = keyGenerator || ((ctx: BaseContext) => `${ctx.platform}:${ctx.from.id}`);

  return async (ctx: BaseContext, next: () => Promise<void>) => {
    // Cast to extended context for middleware extensions
    const extCtx = ctx as ExtendedContext;

    // Skip if skip function returns true
    if (skip && await skip(ctx)) {
      await next();
      return;
    }

    const key = getKey(ctx);
    const info = globalStore.check(key, maxRequests, windowMs);

    // Attach rate limit info to context metadata
    extCtx.rateLimit = info;

    if (info.isLimited) {
      // Rate limit exceeded
      if (onLimitExceeded) {
        await onLimitExceeded(ctx, info.retryAfter || 0);
      } else {
        await ctx.reply({ text: errorMessage });
      }
      return;
    }

    await next();
  };
}

/**
 * Create a custom rate limit store (for distributed systems)
 */
export function createRateLimitStore(
  get: (key: string) => Promise<{ count: number; resetTime: number } | null>,
  set: (key: string, count: number, resetTime: number) => Promise<void>
): {
  check: (key: string, maxRequests: number, windowMs: number) => Promise<RateLimitInfo>;
  reset: (key: string) => Promise<void>;
} {
  return {
    check: async (key: string, maxRequests: number, windowMs: number): Promise<RateLimitInfo> => {
      const now = Date.now();
      const record = await get(key);

      if (!record || now > record.resetTime) {
        const resetTime = now + windowMs;
        await set(key, 1, resetTime);
        return {
          total: 1,
          remaining: maxRequests - 1,
          resetTime,
          isLimited: false,
        };
      }

      const newCount = record.count + 1;
      await set(key, newCount, record.resetTime);

      const isLimited = newCount > maxRequests;
      return {
        total: newCount,
        remaining: Math.max(0, maxRequests - newCount),
        resetTime: record.resetTime,
        isLimited,
        retryAfter: isLimited ? Math.ceil((record.resetTime - now) / 1000) : undefined,
      };
    },
    reset: async (key: string) => {
      // Implementation depends on storage
    },
  };
}

/**
 * Sliding window rate limit middleware
 * More accurate but slightly more complex
 */
export function createSlidingWindowRateLimitMiddleware(
  config: RateLimitMiddlewareConfig
): ContextMiddleware {
  const {
    enabled = true,
    maxRequests,
    windowMs,
    keyGenerator,
    errorMessage = "Too many requests, please try again later.",
    onLimitExceeded,
    skip,
  } = config;

  if (!enabled) {
    return async (_ctx, next) => next();
  }

  // Store request timestamps per key
  const requests = new Map<string, number[]>();

  const getKey = keyGenerator || ((ctx: BaseContext) => `${ctx.platform}:${ctx.from.id}`);

  return async (ctx: BaseContext, next: () => Promise<void>) => {
    // Cast to extended context for middleware extensions
    const extCtx = ctx as ExtendedContext;

    if (skip && await skip(ctx)) {
      await next();
      return;
    }

    const key = getKey(ctx);
    const now = Date.now();
    const windowStart = now - windowMs;

    // Get existing requests
    let timestamps = requests.get(key) || [];

    // Filter out old requests
    timestamps = timestamps.filter((t) => t > windowStart);

    if (timestamps.length >= maxRequests) {
      // Rate limit exceeded
      const oldestRequest = timestamps[0];
      const retryAfter = Math.ceil((oldestRequest + windowMs - now) / 1000);

      extCtx.rateLimit = {
        total: timestamps.length,
        remaining: 0,
        resetTime: oldestRequest + windowMs,
        isLimited: true,
        retryAfter,
      };

      if (onLimitExceeded) {
        await onLimitExceeded(ctx, retryAfter);
      } else {
        await ctx.reply({ text: errorMessage });
      }
      return;
    }

    // Add current request
    timestamps.push(now);
    requests.set(key, timestamps);

    extCtx.rateLimit = {
      total: timestamps.length,
      remaining: maxRequests - timestamps.length,
      resetTime: now + windowMs,
      isLimited: false,
    };

    await next();
  };
}
