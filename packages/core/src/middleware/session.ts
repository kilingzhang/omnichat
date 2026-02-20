/**
 * Session Middleware
 *
 * Provides session management for users across platforms.
 */

import type { ContextMiddleware, SessionMiddlewareConfig, SessionData } from "./types.js";
import type { BaseContext, ExtendedContext } from "../context/types.js";

/**
 * In-memory session store
 */
class SessionStore {
  private sessions = new Map<string, SessionData>();
  private cleanupInterval: ReturnType<typeof setInterval>;

  constructor() {
    // Clean up expired sessions every minute
    this.cleanupInterval = setInterval(() => this.cleanup(), 60 * 1000);
  }

  /**
   * Get session by key
   */
  get(key: string): SessionData | null {
    const session = this.sessions.get(key);
    if (!session) return null;

    // Check if expired
    if (Date.now() > session.expiresAt) {
      this.sessions.delete(key);
      return null;
    }

    return session;
  }

  /**
   * Set session
   */
  set(key: string, data: SessionData): void {
    this.sessions.set(key, data);
  }

  /**
   * Delete session
   */
  delete(key: string): void {
    this.sessions.delete(key);
  }

  /**
   * Clean up expired sessions
   */
  cleanup(): void {
    const now = Date.now();
    for (const [key, session] of this.sessions.entries()) {
      if (now > session.expiresAt) {
        this.sessions.delete(key);
      }
    }
  }

  /**
   * Destroy the store
   */
  destroy(): void {
    clearInterval(this.cleanupInterval);
    this.sessions.clear();
  }
}

/**
 * Create session middleware
 */
export function createSessionMiddleware(config: SessionMiddlewareConfig = {}): ContextMiddleware & { destroy: () => void } {
  const {
    enabled = true,
    ttl = 60 * 60 * 1000, // 1 hour default
    keyPrefix = "session",
    getSession,
    setSession,
    deleteSession,
  } = config;

  // Create local store instance for this middleware
  const localStore = new SessionStore();

  // Base middleware for disabled case
  const disabledMiddleware: ContextMiddleware & { destroy: () => void } = async (_ctx, next) => next();
  disabledMiddleware.destroy = () => {};

  if (!enabled) {
    return disabledMiddleware;
  }

  const middleware = async (ctx: BaseContext, next: () => Promise<void>) => {
    // Cast to extended context for middleware extensions
    const extCtx = ctx as ExtendedContext;

    // Generate session key
    const sessionKey = `${keyPrefix}:${ctx.platform}:${ctx.from.id}`;

    // Try to get existing session
    let session: SessionData | null = null;

    if (getSession) {
      // Use custom storage
      const data = await getSession(sessionKey);
      if (data) {
        session = {
          id: sessionKey,
          userId: ctx.from.id,
          platform: ctx.platform,
          data,
          createdAt: Date.now(),
          updatedAt: Date.now(),
          expiresAt: Date.now() + ttl,
        };
      }
    } else {
      // Use local in-memory store
      session = localStore.get(sessionKey);
    }

    // Create new session if not exists
    if (!session) {
      session = {
        id: sessionKey,
        userId: ctx.from.id,
        platform: ctx.platform,
        data: {},
        createdAt: Date.now(),
        updatedAt: Date.now(),
        expiresAt: Date.now() + ttl,
      };
    }

    // Attach session to context
    extCtx.session = session.data;

    // Helper methods on context
    extCtx.getSession = <T = Record<string, unknown>>(): T => {
      return session!.data as T;
    };

    extCtx.setSession = async (data: Record<string, unknown>): Promise<void> => {
      session!.data = { ...session!.data, ...data };
      session!.updatedAt = Date.now();
      session!.expiresAt = Date.now() + ttl;
    };

    extCtx.clearSession = async (): Promise<void> => {
      session!.data = {};
      session!.updatedAt = Date.now();

      if (deleteSession) {
        await deleteSession(sessionKey);
      } else {
        localStore.delete(sessionKey);
      }
    };

    try {
      await next();
    } finally {
      // Save session after handler completes
      if (setSession) {
        await setSession(sessionKey, session.data, ttl);
      } else {
        session.updatedAt = Date.now();
        session.expiresAt = Date.now() + ttl;
        localStore.set(sessionKey, session);
      }
    }
  };

  // Add destroy method to middleware
  (middleware as ContextMiddleware & { destroy: () => void }).destroy = () => {
    localStore.destroy();
  };

  return middleware as ContextMiddleware & { destroy: () => void };
}

/**
 * Get session from context
 */
export function getSession<T = Record<string, unknown>>(ctx: BaseContext): T | undefined {
  return (ctx as ExtendedContext).session as T | undefined;
}

/**
 * Set session data on context
 */
export async function setSession(
  ctx: BaseContext,
  data: Record<string, unknown>
): Promise<void> {
  const extCtx = ctx as ExtendedContext;
  if (typeof extCtx.setSession === "function") {
    await extCtx.setSession(data);
  }
}

/**
 * Clear session on context
 */
export async function clearSession(ctx: BaseContext): Promise<void> {
  const extCtx = ctx as ExtendedContext;
  if (typeof extCtx.clearSession === "function") {
    await extCtx.clearSession();
  }
}

/**
 * Session store for external use
 */
export { SessionStore };
