/**
 * Middleware Runner
 *
 * Manages and executes middleware chains for context processing.
 */

import type { BaseContext } from "../context/types.js";
import type { ContextMiddleware } from "./types.js";
import type { Message } from "../models/message.js";
import { createContext } from "../context/factory.js";
import { registerPlatformContexts } from "../context/register.js";
import type { FullAdapter } from "../core/adapter.js";

// Auto-register platform contexts
registerPlatformContexts();

/**
 * Middleware execution context
 */
export interface MiddlewareExecutionContext {
  /** Adapter for the platform */
  adapter: FullAdapter;

  /** Original message */
  message: Message;

  /** Context (created from message) */
  ctx: BaseContext;

  /** Additional metadata */
  metadata: Record<string, unknown>;
}

/**
 * Middleware runner - manages and executes middleware chains
 */
export class MiddlewareRunner {
  private middlewares: ContextMiddleware[] = [];

  /**
   * Add middleware to the chain
   * @returns this for chaining
   */
  use(middleware: ContextMiddleware): this {
    this.middlewares.push(middleware);
    return this;
  }

  /**
   * Add multiple middlewares
   * @returns this for chaining
   */
  useAll(middlewares: ContextMiddleware[]): this {
    this.middlewares.push(...middlewares);
    return this;
  }

  /**
   * Remove all middlewares
   */
  clear(): void {
    this.middlewares = [];
  }

  /**
   * Get middleware count
   */
  get length(): number {
    return this.middlewares.length;
  }

  /**
   * Execute the middleware chain
   * @param adapter - Platform adapter
   * @param message - Incoming message
   * @param handler - Final handler to execute after all middlewares
   */
  async execute(
    adapter: FullAdapter,
    message: Message,
    handler: (ctx: BaseContext) => Promise<void>
  ): Promise<void> {
    // Create context from message
    const ctx = createContext(adapter, message);

    let index = 0;

    const next = async (): Promise<void> => {
      if (index >= this.middlewares.length) {
        // All middlewares done, execute final handler
        await handler(ctx);
        return;
      }

      const middleware = this.middlewares[index++];
      await middleware(ctx, next);
    };

    await next();
  }

}

/**
 * Create a middleware runner
 */
export function createMiddlewareRunner(): MiddlewareRunner {
  return new MiddlewareRunner();
}

/**
 * Compose multiple middlewares into one
 */
export function compose(...middlewares: ContextMiddleware[]): ContextMiddleware {
  return async (ctx: BaseContext, next: () => Promise<void>) => {
    let index = 0;

    const dispatch = async (): Promise<void> => {
      if (index >= middlewares.length) {
        await next();
        return;
      }

      const middleware = middlewares[index++];
      await middleware(ctx, dispatch);
    };

    await dispatch();
  };
}

/**
 * Create conditional middleware
 * Only executes if condition is true
 */
export function when(
  condition: (ctx: BaseContext) => boolean | Promise<boolean>,
  middleware: ContextMiddleware
): ContextMiddleware {
  return async (ctx: BaseContext, next: () => Promise<void>) => {
    if (await condition(ctx)) {
      await middleware(ctx, next);
    } else {
      await next();
    }
  };
}

/**
 * Create platform-specific middleware
 * Only executes for specified platforms
 */
export function forPlatforms(
  platforms: string | string[],
  middleware: ContextMiddleware
): ContextMiddleware {
  const platformList = Array.isArray(platforms) ? platforms : [platforms];

  return async (ctx: BaseContext, next: () => Promise<void>) => {
    if (platformList.includes(ctx.platform)) {
      await middleware(ctx, next);
    } else {
      await next();
    }
  };
}

/**
 * Create chat-type-specific middleware
 * Only executes for specified chat types
 */
export function forChatTypes(
  chatTypes: string | string[],
  middleware: ContextMiddleware
): ContextMiddleware {
  const typeList = Array.isArray(chatTypes) ? chatTypes : [chatTypes];

  return async (ctx: BaseContext, next: () => Promise<void>) => {
    const chatType = ctx.chat?.type;
    if (chatType && typeList.includes(chatType)) {
      await middleware(ctx, next);
    } else {
      await next();
    }
  };
}

/**
 * Create timeout middleware
 * Throws error if handler takes too long
 */
export function timeout(ms: number, message?: string): ContextMiddleware {
  return async (_ctx: BaseContext, next: () => Promise<void>) => {
    const timeoutPromise = new Promise<never>((_, reject) => {
      setTimeout(() => {
        reject(new Error(message || `Middleware timeout after ${ms}ms`));
      }, ms);
    });

    await Promise.race([next(), timeoutPromise]);
  };
}

/**
 * Create error boundary middleware
 * Catches errors and optionally handles them
 */
export function errorBoundary(
  handler: (ctx: BaseContext, error: Error) => Promise<void> | void
): ContextMiddleware {
  return async (ctx: BaseContext, next: () => Promise<void>) => {
    try {
      await next();
    } catch (error) {
      await handler(ctx, error as Error);
    }
  };
}
