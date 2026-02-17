import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  MiddlewareRunner,
  createMiddlewareRunner,
  compose,
  when,
  forPlatforms,
  forChatTypes,
  timeout,
  errorBoundary,
  createLoggingMiddleware,
  createRateLimitMiddleware,
  createSessionMiddleware,
  createPermissionMiddleware,
  createErrorHandlerMiddleware,
} from "./index.js";
import type { ContextMiddleware } from "./types.js";
import type { BaseContext } from "../context/types.js";
import type { FullAdapter, Capabilities } from "../index.js";

/**
 * Extended context types for middleware testing
 */
interface RateLimitContext extends BaseContext {
  rateLimit?: {
    total: number;
    remaining: number;
    resetTime: number;
    isLimited: boolean;
  };
}

interface SessionContext extends BaseContext {
  session?: Record<string, unknown>;
  getSession?: () => Record<string, unknown>;
  setSession?: (data: Record<string, unknown>) => Promise<void>;
  clearSession?: () => Promise<void>;
}

// Create mock adapter
function createMockAdapter(platform: string = "test"): FullAdapter {
  return {
    platform,
    init: vi.fn(),
    send: vi.fn().mockResolvedValue({
      platform,
      messageId: "test-msg-123",
      chatId: "chat-123",
      timestamp: Date.now(),
    }),
    onMessage: vi.fn(),
    getCapabilities: vi.fn().mockReturnValue({
      base: { sendText: true, sendMedia: true, receive: true },
      conversation: { reply: true, edit: true, delete: true },
      interaction: { buttons: true, reactions: true },
    } as unknown as Capabilities),
    destroy: vi.fn(),
    reply: vi.fn().mockResolvedValue({
      platform,
      messageId: "reply-123",
      chatId: "chat-123",
      timestamp: Date.now(),
    }),
  } as unknown as FullAdapter;
}

// Create mock context
function createMockContext(platform: string = "test", overrides: Partial<BaseContext> = {}): BaseContext {
  return {
    platform,
    messageId: "msg-123",
    chatId: "chat-123",
    from: { id: "user-123", name: "Test User" },
    text: "Hello!",
    timestamp: Date.now(),
    reply: vi.fn().mockResolvedValue({ platform, messageId: "reply-123", chatId: "chat-123", timestamp: Date.now() }),
    edit: vi.fn().mockResolvedValue({ platform, messageId: "edit-123", chatId: "chat-123", timestamp: Date.now() }),
    delete: vi.fn().mockResolvedValue(undefined),
    react: vi.fn().mockResolvedValue(undefined),
    typing: vi.fn().mockResolvedValue(undefined),
    sendText: vi.fn().mockResolvedValue({ platform, messageId: "send-123", chatId: "chat-123", timestamp: Date.now() }),
    sendPhoto: vi.fn().mockResolvedValue({ platform, messageId: "photo-123", chatId: "chat-123", timestamp: Date.now() }),
    getAdapter: vi.fn().mockReturnValue(createMockAdapter(platform)),
    ...overrides,
  } as unknown as BaseContext;
}

describe("MiddlewareRunner", () => {
  let runner: MiddlewareRunner;

  beforeEach(() => {
    runner = createMiddlewareRunner();
  });

  describe("use", () => {
    it("should add middleware to chain", () => {
      const middleware: ContextMiddleware = async (_ctx, next) => next();
      runner.use(middleware);

      expect(runner.length).toBe(1);
    });

    it("should return this for chaining", () => {
      const middleware: ContextMiddleware = async (_ctx, next) => next();
      const result = runner.use(middleware);

      expect(result).toBe(runner);
    });
  });

  describe("useAll", () => {
    it("should add multiple middlewares", () => {
      const middlewares: ContextMiddleware[] = [
        async (_ctx, next) => next(),
        async (_ctx, next) => next(),
      ];
      runner.useAll(middlewares);

      expect(runner.length).toBe(2);
    });
  });

  describe("clear", () => {
    it("should remove all middlewares", () => {
      runner.use(async (_ctx, next) => next());
      runner.use(async (_ctx, next) => next());
      runner.clear();

      expect(runner.length).toBe(0);
    });
  });

  describe("execute", () => {
    it("should execute middlewares in order", async () => {
      const order: number[] = [];

      runner
        .use(async (_ctx, next) => {
          order.push(1);
          await next();
        })
        .use(async (_ctx, next) => {
          order.push(2);
          await next();
        });

      const adapter = createMockAdapter();
      const message = {
        platform: "test",
        type: "text" as const,
        from: { id: "user-123", name: "Test" },
        to: { id: "chat-123", name: "Chat", type: "group" as const },
        content: { text: "Hello" },
        messageId: "msg-123",
        timestamp: Date.now(),
      };

      await runner.execute(adapter, message, async () => {
        order.push(3);
      });

      expect(order).toEqual([1, 2, 3]);
    });

    it("should stop chain if next() is not called", async () => {
      const order: number[] = [];

      runner.use(async (_ctx, _next) => {
        order.push(1);
        // Don't call next()
      });

      const adapter = createMockAdapter();
      const message = {
        platform: "test",
        type: "text" as const,
        from: { id: "user-123", name: "Test" },
        to: { id: "chat-123", name: "Chat", type: "group" as const },
        content: { text: "Hello" },
        messageId: "msg-123",
        timestamp: Date.now(),
      };

      await runner.execute(adapter, message, async () => {
        order.push(2);
      });

      expect(order).toEqual([1]);
    });
  });
});

describe("compose", () => {
  it("should compose multiple middlewares into one", async () => {
    const order: number[] = [];
    const ctx = createMockContext();

    const composed = compose(
      async (_ctx, next) => {
        order.push(1);
        await next();
      },
      async (_ctx, next) => {
        order.push(2);
        await next();
      }
    );

    await composed(ctx, async () => {
      order.push(3);
    });

    expect(order).toEqual([1, 2, 3]);
  });
});

describe("when", () => {
  it("should execute middleware if condition is true", async () => {
    const called = vi.fn();
    const ctx = createMockContext();

    const middleware = when(
      () => true,
      async (_ctx, next) => {
        called();
        await next();
      }
    );

    await middleware(ctx, async () => {});

    expect(called).toHaveBeenCalled();
  });

  it("should skip middleware if condition is false", async () => {
    const called = vi.fn();
    const ctx = createMockContext();

    const middleware = when(
      () => false,
      async (_ctx, next) => {
        called();
        await next();
      }
    );

    await middleware(ctx, async () => {});

    expect(called).not.toHaveBeenCalled();
  });
});

describe("forPlatforms", () => {
  it("should execute middleware for matching platform", async () => {
    const called = vi.fn();
    const ctx = createMockContext("telegram");

    const middleware = forPlatforms("telegram", async (_ctx, next) => {
      called();
      await next();
    });

    await middleware(ctx, async () => {});

    expect(called).toHaveBeenCalled();
  });

  it("should skip middleware for non-matching platform", async () => {
    const called = vi.fn();
    const ctx = createMockContext("discord");

    const middleware = forPlatforms("telegram", async (_ctx, next) => {
      called();
      await next();
    });

    await middleware(ctx, async () => {});

    expect(called).not.toHaveBeenCalled();
  });
});

describe("forChatTypes", () => {
  it("should execute middleware for matching chat type", async () => {
    const called = vi.fn();
    const ctx = createMockContext("test", { chat: { id: "chat-123", type: "group" } });

    const middleware = forChatTypes("group", async (_ctx, next) => {
      called();
      await next();
    });

    await middleware(ctx, async () => {});

    expect(called).toHaveBeenCalled();
  });

  it("should skip middleware for non-matching chat type", async () => {
    const called = vi.fn();
    const ctx = createMockContext("test", { chat: { id: "chat-123", type: "private" } });

    const middleware = forChatTypes("group", async (_ctx, next) => {
      called();
      await next();
    });

    await middleware(ctx, async () => {});

    expect(called).not.toHaveBeenCalled();
  });
});

describe("timeout", () => {
  it("should throw error if handler takes too long", async () => {
    const ctx = createMockContext();
    const middleware = timeout(10);

    await expect(
      middleware(ctx, async () => {
        await new Promise((resolve) => setTimeout(resolve, 100));
      })
    ).rejects.toThrow("timeout");
  });

  it("should not throw if handler completes in time", async () => {
    const ctx = createMockContext();
    const middleware = timeout(1000);

    await expect(
      middleware(ctx, async () => {
        // Quick handler
      })
    ).resolves.toBeUndefined();
  });
});

describe("errorBoundary", () => {
  it("should catch errors", async () => {
    const errorHandler = vi.fn();
    const ctx = createMockContext();

    const middleware = errorBoundary(async (_ctx, error) => {
      errorHandler(error.message);
    });

    await middleware(ctx, async () => {
      throw new Error("Test error");
    });

    expect(errorHandler).toHaveBeenCalledWith("Test error");
  });
});

describe("createRateLimitMiddleware", () => {
  it("should allow requests under limit", async () => {
    const middleware = createRateLimitMiddleware({
      maxRequests: 5,
      windowMs: 60000,
    });

    const ctx = createMockContext();

    await middleware(ctx, async () => {});
    await middleware(ctx, async () => {});
    await middleware(ctx, async () => {});

    expect((ctx as RateLimitContext).rateLimit!.total).toBe(3);
    expect((ctx as RateLimitContext).rateLimit!.isLimited).toBe(false);
  });

  it("should block requests over limit", async () => {
    const replyMock = vi.fn().mockResolvedValue(undefined);
    const middleware = createRateLimitMiddleware({
      maxRequests: 2,
      windowMs: 60000,
    });

    const ctx = createMockContext("test", { reply: replyMock });

    await middleware(ctx, async () => {});
    await middleware(ctx, async () => {});
    await middleware(ctx, async () => {});

    // Third request should be blocked
    expect((ctx as RateLimitContext).rateLimit!.isLimited).toBe(true);
  });

  it("should skip if skip function returns true", async () => {
    const middleware = createRateLimitMiddleware({
      maxRequests: 1,
      windowMs: 60000,
      skip: (ctx) => ctx.from.id === "admin",
    });

    const adminCtx = createMockContext("test", { from: { id: "admin", name: "Admin" } });

    // Should not be limited for admin
    await middleware(adminCtx, async () => {});
    await middleware(adminCtx, async () => {});

    expect((adminCtx as RateLimitContext).rateLimit?.isLimited).toBeFalsy();
  });
});

describe("createSessionMiddleware", () => {
  it("should create and attach session to context", async () => {
    const middleware = createSessionMiddleware();
    const ctx = createMockContext();

    await middleware(ctx, async () => {
      expect((ctx as SessionContext).session).toBeDefined();
    });
  });

  it("should allow setting session data", async () => {
    const middleware = createSessionMiddleware();
    const ctx = createMockContext();

    await middleware(ctx, async () => {
      await (ctx as SessionContext).setSession!({ foo: "bar" });
      const session = (ctx as SessionContext).getSession!();
      expect(session.foo).toBe("bar");
    });
  });

  it("should allow clearing session", async () => {
    const middleware = createSessionMiddleware();
    const ctx = createMockContext();

    await middleware(ctx, async () => {
      await (ctx as SessionContext).setSession!({ foo: "bar" });
      await (ctx as SessionContext).clearSession!();
      const session = (ctx as SessionContext).getSession!();
      expect(Object.keys(session).length).toBe(0);
    });
  });
});

describe("createPermissionMiddleware", () => {
  it("should allow admin users", async () => {
    const middleware = createPermissionMiddleware({
      adminIds: ["admin-123"],
    });

    const ctx = createMockContext("test", { from: { id: "admin-123", name: "Admin" } });
    const called = vi.fn();

    await middleware(ctx, async () => {
      called();
    });

    expect(called).toHaveBeenCalled();
  });

  it("should block non-admin users", async () => {
    const replyMock = vi.fn().mockResolvedValue(undefined);
    const middleware = createPermissionMiddleware({
      adminIds: ["admin-123"],
    });

    const ctx = createMockContext("test", {
      from: { id: "user-456", name: "User" },
      reply: replyMock,
    });
    const called = vi.fn();

    await middleware(ctx, async () => {
      called();
    });

    expect(called).not.toHaveBeenCalled();
    expect(replyMock).toHaveBeenCalled();
  });
});

describe("createErrorHandlerMiddleware", () => {
  it("should catch and log errors", async () => {
    const onError = vi.fn();
    const middleware = createErrorHandlerMiddleware({
      onError,
      logErrors: false,
    });

    const ctx = createMockContext();

    await middleware(ctx, async () => {
      throw new Error("Test error");
    });

    expect(onError).toHaveBeenCalled();
  });

  it("should send error message to user", async () => {
    const replyMock = vi.fn().mockResolvedValue(undefined);
    const middleware = createErrorHandlerMiddleware({
      sendErrorMessage: true,
      errorMessage: "Something went wrong",
      logErrors: false,
    });

    const ctx = createMockContext("test", { reply: replyMock });

    await expect(
      middleware(ctx, async () => {
        throw new Error("Test error");
      })
    ).rejects.toThrow();

    expect(replyMock).toHaveBeenCalledWith({ text: "Something went wrong" });
  });
});

describe("createLoggingMiddleware", () => {
  it("should log messages", async () => {
    const logs: string[] = [];
    const middleware = createLoggingMiddleware({
      logFn: (level, message) => {
        logs.push(`${level}: ${message}`);
      },
    });

    const ctx = createMockContext();

    await middleware(ctx, async () => {});

    expect(logs.length).toBeGreaterThan(0);
    expect(logs[0]).toContain("Incoming message");
  });

  it("should filter by platform", async () => {
    const logs: string[] = [];
    const middleware = createLoggingMiddleware({
      platforms: ["telegram"],
      logFn: (level, message) => {
        logs.push(`${level}: ${message}`);
      },
    });

    const discordCtx = createMockContext("discord");

    await middleware(discordCtx, async () => {});

    // Should not log for discord when filtered to telegram
    expect(logs.length).toBe(0);
  });
});
