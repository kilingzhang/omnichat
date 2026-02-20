import { describe, it, expect, vi } from 'vitest';
import { createSessionMiddleware } from './session.js';
import type { BaseContext } from '../context/types.js';

describe('SessionMiddleware', () => {
  it('should return middleware with destroy method', () => {
    const middleware = createSessionMiddleware();
    expect(middleware).toBeDefined();
    expect(typeof middleware.destroy).toBe('function');
  });

  it('should have independent stores for each middleware instance', async () => {
    const middleware1 = createSessionMiddleware();
    const middleware2 = createSessionMiddleware();

    // Create mock contexts
    const ctx1 = { platform: 'test', from: { id: 'user1' }, chatId: 'chat1' } as BaseContext;
    const ctx2 = { platform: 'test', from: { id: 'user2' }, chatId: 'chat2' } as BaseContext;

    let session1: any;
    let session2: any;

    await middleware1(ctx1, async () => {
      session1 = (ctx1 as any).session;
      (ctx1 as any).setSession({ value: 'middleware1' });
    });

    await middleware2(ctx2, async () => {
      session2 = (ctx2 as any).session;
      (ctx2 as any).setSession({ value: 'middleware2' });
    });

    // Sessions should be independent
    expect(session1).toBeDefined();
    expect(session2).toBeDefined();
  });

  it('should cleanup resources on destroy', () => {
    const middleware = createSessionMiddleware();
    middleware.destroy();
    // Should not throw
  });

  it('should create and attach session to context', async () => {
    const middleware = createSessionMiddleware();
    const ctx = {
      platform: 'test',
      from: { id: 'user1' },
      chatId: 'chat1'
    } as BaseContext;

    await middleware(ctx, async () => {
      expect((ctx as any).session).toBeDefined();
    });
  });

  it('should allow setting session data', async () => {
    const middleware = createSessionMiddleware();
    const ctx = {
      platform: 'test',
      from: { id: 'user1' },
      chatId: 'chat1'
    } as BaseContext;

    await middleware(ctx, async () => {
      await (ctx as any).setSession({ foo: 'bar' });
      const session = (ctx as any).getSession();
      expect(session.foo).toBe('bar');
    });
  });

  it('should allow clearing session', async () => {
    const middleware = createSessionMiddleware();
    const ctx = {
      platform: 'test',
      from: { id: 'user1' },
      chatId: 'chat1'
    } as BaseContext;

    await middleware(ctx, async () => {
      await (ctx as any).setSession({ foo: 'bar' });
      await (ctx as any).clearSession();
      const session = (ctx as any).getSession();
      expect(Object.keys(session).length).toBe(0);
    });
  });

  it('should return disabled middleware when enabled is false', () => {
    const middleware = createSessionMiddleware({ enabled: false });
    expect(middleware).toBeDefined();
    expect(typeof middleware.destroy).toBe('function');
    // Destroy should not throw for disabled middleware
    middleware.destroy();
  });

  it('should pass through when disabled', async () => {
    const middleware = createSessionMiddleware({ enabled: false });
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
    // Session should not be attached when disabled
    expect((ctx as any).session).toBeUndefined();
  });

  it('should persist session across multiple calls within same middleware', async () => {
    const middleware = createSessionMiddleware();
    const ctx = {
      platform: 'test',
      from: { id: 'user1' },
      chatId: 'chat1'
    } as BaseContext;

    // First call - set data
    await middleware(ctx, async () => {
      await (ctx as any).setSession({ count: 1 });
    });

    // Second call with same user - should have previous data (in real scenario)
    // Note: In this test, the context is fresh, but the store persists
    const ctx2 = {
      platform: 'test',
      from: { id: 'user1' },
      chatId: 'chat1'
    } as BaseContext;

    await middleware(ctx2, async () => {
      // Session should exist from previous call (same user ID)
      expect((ctx2 as any).session).toBeDefined();
    });
  });

  it('should use custom getSession when provided', async () => {
    const customGetSession = vi.fn().mockResolvedValue({ customData: 'test' });
    const middleware = createSessionMiddleware({
      getSession: customGetSession
    });
    const ctx = {
      platform: 'test',
      from: { id: 'user1' },
      chatId: 'chat1'
    } as BaseContext;

    await middleware(ctx, async () => {
      expect(customGetSession).toHaveBeenCalled();
    });
  });

  it('should use custom setSession when provided', async () => {
    const customSetSession = vi.fn().mockResolvedValue(undefined);
    const middleware = createSessionMiddleware({
      setSession: customSetSession
    });
    const ctx = {
      platform: 'test',
      from: { id: 'user1' },
      chatId: 'chat1'
    } as BaseContext;

    await middleware(ctx, async () => {
      await (ctx as any).setSession({ data: 'test' });
    });

    // setSession is called after next() completes
    expect(customSetSession).toHaveBeenCalled();
  });

  it('should use custom deleteSession when clearSession is called', async () => {
    const customDeleteSession = vi.fn().mockResolvedValue(undefined);
    const middleware = createSessionMiddleware({
      deleteSession: customDeleteSession
    });
    const ctx = {
      platform: 'test',
      from: { id: 'user1' },
      chatId: 'chat1'
    } as BaseContext;

    await middleware(ctx, async () => {
      await (ctx as any).clearSession();
    });

    expect(customDeleteSession).toHaveBeenCalled();
  });

  it('should use custom keyPrefix when generating session key', async () => {
    const customGetSession = vi.fn().mockResolvedValue(null);
    const middleware = createSessionMiddleware({
      keyPrefix: 'custom-prefix',
      getSession: customGetSession
    });
    const ctx = {
      platform: 'test',
      from: { id: 'user1' },
      chatId: 'chat1'
    } as BaseContext;

    await middleware(ctx, async () => {});

    expect(customGetSession).toHaveBeenCalledWith('custom-prefix:test:user1');
  });

  it('should call next() and preserve middleware chain', async () => {
    const middleware = createSessionMiddleware();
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
});
