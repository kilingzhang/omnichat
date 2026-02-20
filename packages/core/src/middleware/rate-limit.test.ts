import { describe, it, expect, vi } from 'vitest';
import { createRateLimitMiddleware } from './rate-limit.js';
import type { BaseContext } from '../context/types.js';

describe('RateLimitMiddleware', () => {
  it('should return middleware with destroy method', () => {
    const middleware = createRateLimitMiddleware({
      maxRequests: 5,
      windowMs: 60000,
    });
    expect(middleware).toBeDefined();
    expect(typeof middleware.destroy).toBe('function');
  });

  it('should cleanup resources on destroy', () => {
    const middleware = createRateLimitMiddleware({
      maxRequests: 5,
      windowMs: 60000,
    });
    middleware.destroy();
    // Should not throw
  });

  it('should allow requests under limit', async () => {
    const middleware = createRateLimitMiddleware({
      maxRequests: 5,
      windowMs: 60000,
    });

    const ctx = {
      platform: 'test',
      from: { id: 'user1' },
      chatId: 'chat1'
    } as BaseContext;

    await middleware(ctx, async () => {});
    await middleware(ctx, async () => {});
    await middleware(ctx, async () => {});

    expect((ctx as any).rateLimit.total).toBe(3);
    expect((ctx as any).rateLimit.isLimited).toBe(false);
  });

  it('should block requests over limit', async () => {
    const replyMock = vi.fn().mockResolvedValue(undefined);
    const middleware = createRateLimitMiddleware({
      maxRequests: 2,
      windowMs: 60000,
    });

    const ctx = {
      platform: 'test',
      from: { id: 'user1' },
      chatId: 'chat1',
      reply: replyMock
    } as unknown as BaseContext;

    await middleware(ctx, async () => {});
    await middleware(ctx, async () => {});
    await middleware(ctx, async () => {});

    // Third request should be blocked
    expect((ctx as any).rateLimit.isLimited).toBe(true);
  });

  it('should return disabled middleware when enabled is false', () => {
    const middleware = createRateLimitMiddleware({
      maxRequests: 5,
      windowMs: 60000,
      enabled: false,
    });
    expect(middleware).toBeDefined();
    expect(typeof middleware.destroy).toBe('function');
    // Destroy should not throw for disabled middleware
    middleware.destroy();
  });

  it('should pass through when disabled', async () => {
    const middleware = createRateLimitMiddleware({
      maxRequests: 1,
      windowMs: 60000,
      enabled: false,
    });
    const ctx = {
      platform: 'test',
      from: { id: 'user1' },
      chatId: 'chat1'
    } as BaseContext;

    let nextCalled = false;
    await middleware(ctx, async () => {
      nextCalled = true;
    });

    expect(nextCalled).toBe(true);
    // rateLimit should not be attached when disabled
    expect((ctx as any).rateLimit).toBeUndefined();
  });

  it('should skip if skip function returns true', async () => {
    const middleware = createRateLimitMiddleware({
      maxRequests: 1,
      windowMs: 60000,
      skip: (ctx) => ctx.from.id === 'admin',
    });

    const ctx = {
      platform: 'test',
      from: { id: 'admin' },
      chatId: 'chat1'
    } as BaseContext;

    // Should not be limited for admin
    await middleware(ctx, async () => {});
    await middleware(ctx, async () => {});

    // When skipped, rate limit is still attached but not enforced
    expect((ctx as any).rateLimit?.isLimited).toBeFalsy();
  });

  it('should use custom keyGenerator', async () => {
    const middleware = createRateLimitMiddleware({
      maxRequests: 5,
      windowMs: 60000,
      keyGenerator: (ctx) => `custom:${ctx.chatId}`,
    });

    const ctx = {
      platform: 'test',
      from: { id: 'user1' },
      chatId: 'chat1'
    } as BaseContext;

    await middleware(ctx, async () => {});

    expect((ctx as any).rateLimit).toBeDefined();
  });

  it('should call onLimitExceeded when rate limited', async () => {
    const onLimitExceeded = vi.fn();
    const middleware = createRateLimitMiddleware({
      maxRequests: 1,
      windowMs: 60000,
      onLimitExceeded,
    });

    const ctx = {
      platform: 'test',
      from: { id: 'user1' },
      chatId: 'chat1',
      reply: vi.fn().mockResolvedValue(undefined)
    } as BaseContext;

    await middleware(ctx, async () => {});
    await middleware(ctx, async () => {}); // Should be limited

    expect(onLimitExceeded).toHaveBeenCalled();
  });

  it('should use custom errorMessage', async () => {
    const replyMock = vi.fn().mockResolvedValue(undefined);
    const middleware = createRateLimitMiddleware({
      maxRequests: 1,
      windowMs: 60000,
      errorMessage: 'Too many requests!',
    });

    const ctx = {
      platform: 'test',
      from: { id: 'user1' },
      chatId: 'chat1',
      reply: replyMock
    } as unknown as BaseContext;

    await middleware(ctx, async () => {});
    await middleware(ctx, async () => {}); // Should be limited

    expect(replyMock).toHaveBeenCalledWith({ text: 'Too many requests!' });
  });

  it('should attach rate limit info to context', async () => {
    const middleware = createRateLimitMiddleware({
      maxRequests: 5,
      windowMs: 60000,
    });

    const ctx = {
      platform: 'test',
      from: { id: 'user1' },
      chatId: 'chat1'
    } as BaseContext;

    await middleware(ctx, async () => {});

    expect((ctx as any).rateLimit).toBeDefined();
    expect((ctx as any).rateLimit.total).toBe(1);
    expect((ctx as any).rateLimit.remaining).toBe(4);
    expect((ctx as any).rateLimit.resetTime).toBeDefined();
    expect((ctx as any).rateLimit.isLimited).toBe(false);
  });

  it('should include retryAfter when rate limited', async () => {
    const middleware = createRateLimitMiddleware({
      maxRequests: 1,
      windowMs: 60000,
    });

    const ctx = {
      platform: 'test',
      from: { id: 'user1' },
      chatId: 'chat1',
      reply: vi.fn().mockResolvedValue(undefined)
    } as BaseContext;

    await middleware(ctx, async () => {});
    await middleware(ctx, async () => {}); // Should be limited

    expect((ctx as any).rateLimit.retryAfter).toBeDefined();
    expect((ctx as any).rateLimit.retryAfter).toBeGreaterThan(0);
  });

  it('should have independent rate limit stores for different users', async () => {
    const middleware = createRateLimitMiddleware({
      maxRequests: 2,
      windowMs: 60000,
    });

    const ctx1 = {
      platform: 'test',
      from: { id: 'user1' },
      chatId: 'chat1'
    } as BaseContext;

    const ctx2 = {
      platform: 'test',
      from: { id: 'user2' },
      chatId: 'chat1'
    } as BaseContext;

    // User 1 makes 2 requests
    await middleware(ctx1, async () => {});
    await middleware(ctx1, async () => {});

    // User 2 should still have full allowance
    await middleware(ctx2, async () => {});

    expect((ctx1 as any).rateLimit.total).toBe(2);
    expect((ctx2 as any).rateLimit.total).toBe(1);
    expect((ctx2 as any).rateLimit.isLimited).toBe(false);
  });

  it('should call next() when not rate limited', async () => {
    const middleware = createRateLimitMiddleware({
      maxRequests: 5,
      windowMs: 60000,
    });

    const ctx = {
      platform: 'test',
      from: { id: 'user1' },
      chatId: 'chat1'
    } as BaseContext;

    let nextCalled = false;
    await middleware(ctx, async () => {
      nextCalled = true;
    });

    expect(nextCalled).toBe(true);
  });

  it('should not call next() when rate limited', async () => {
    const middleware = createRateLimitMiddleware({
      maxRequests: 1,
      windowMs: 60000,
    });

    const ctx = {
      platform: 'test',
      from: { id: 'user1' },
      chatId: 'chat1',
      reply: vi.fn().mockResolvedValue(undefined)
    } as BaseContext;

    await middleware(ctx, async () => {});

    let nextCalled = false;
    await middleware(ctx, async () => {
      nextCalled = true;
    });

    expect(nextCalled).toBe(false);
  });
});
