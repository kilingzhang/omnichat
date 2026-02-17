/**
 * Middleware Types
 *
 * Defines the types for the middleware system.
 */

import type { BaseContext } from "../context/types.js";

/**
 * Context-based middleware function (recommended)
 * Receives a context and must call next() to continue the chain
 *
 * @example
 * ```typescript
 * const myMiddleware: ContextMiddleware = async (ctx, next) => {
 *   console.log(`Processing: ${ctx.text}`);
 *   await next();
 *   console.log(`Done: ${ctx.text}`);
 * };
 * ```
 */
export type ContextMiddleware = (
  ctx: BaseContext,
  next: () => Promise<void>
) => Promise<void>;

/**
 * Middleware configuration base
 */
export interface MiddlewareConfig {
  /** Enable/disable middleware */
  enabled?: boolean;
}

/**
 * Logging middleware configuration
 */
export interface LoggingMiddlewareConfig extends MiddlewareConfig {
  /** Log level: 'debug', 'info', 'warn', 'error' */
  level?: "debug" | "info" | "warn" | "error";

  /** Include message content in logs */
  includeContent?: boolean;

  /** Include user info in logs */
  includeUser?: boolean;

  /** Include timestamp */
  includeTimestamp?: boolean;

  /** Custom log function (defaults to console) */
  logFn?: (level: string, message: string, data?: Record<string, unknown>) => void;

  /** Filter platforms (only log for these platforms, empty = all) */
  platforms?: string[];
}

/**
 * Rate limit middleware configuration
 */
export interface RateLimitMiddlewareConfig extends MiddlewareConfig {
  /** Maximum requests per window */
  maxRequests: number;

  /** Time window in milliseconds */
  windowMs: number;

  /** Key generator function (defaults to user ID) */
  keyGenerator?: (ctx: BaseContext) => string;

  /** Custom error message */
  errorMessage?: string;

  /** Callback when rate limit is exceeded */
  onLimitExceeded?: (ctx: BaseContext, retryAfter: number) => Promise<void> | void;

  /** Skip function (return true to skip rate limiting) */
  skip?: (ctx: BaseContext) => boolean | Promise<boolean>;
}

/**
 * Session middleware configuration
 */
export interface SessionMiddlewareConfig extends MiddlewareConfig {
  /** Session TTL in milliseconds (default: 1 hour) */
  ttl?: number;

  /** Session key prefix */
  keyPrefix?: string;

  /** Get session from storage */
  getSession?: (key: string) => Promise<Record<string, unknown> | null>;

  /** Save session to storage */
  setSession?: (key: string, data: Record<string, unknown>, ttl: number) => Promise<void>;

  /** Delete session from storage */
  deleteSession?: (key: string) => Promise<void>;
}

/**
 * I18n middleware configuration
 */
export interface I18nMiddlewareConfig extends MiddlewareConfig {
  /** Default locale */
  defaultLocale?: string;

  /** Get locale for user */
  getLocale?: (ctx: BaseContext) => string | Promise<string>;

  /** Translation function */
  t?: (key: string, locale: string, params?: Record<string, unknown>) => string;

  /** Translation files directory */
  translationsDir?: string;
}

/**
 * Permission middleware configuration
 */
export interface PermissionMiddlewareConfig extends MiddlewareConfig {
  /** Admin user IDs */
  adminIds?: string[];

  /** Admin role IDs (Discord) */
  adminRoleIds?: string[];

  /** Check if user is admin */
  isAdmin?: (ctx: BaseContext) => boolean | Promise<boolean>;

  /** Permission denied message */
  deniedMessage?: string;
}

/**
 * Filter middleware configuration
 */
export interface FilterMiddlewareConfig extends MiddlewareConfig {
  /** Event types to filter */
  eventTypes?: string[];

  /** Platforms to filter */
  platforms?: string[];

  /** Chat types to filter */
  chatTypes?: string[];

  /** Custom filter function */
  filter?: (ctx: BaseContext) => boolean | Promise<boolean>;
}

/**
 * Timing middleware configuration
 */
export interface TimingMiddlewareConfig extends MiddlewareConfig {
  /** Warn threshold in milliseconds */
  warnThreshold?: number;

  /** Log slow requests */
  logSlowRequests?: boolean;

  /** Custom timing callback */
  onTiming?: (ctx: BaseContext, duration: number) => void;
}

/**
 * Error handler middleware configuration
 */
export interface ErrorHandlerMiddlewareConfig extends MiddlewareConfig {
  /** Custom error handler */
  onError?: (ctx: BaseContext, error: Error) => Promise<void> | void;

  /** Log errors */
  logErrors?: boolean;

  /** Send error message to user */
  sendErrorMessage?: boolean;

  /** Custom error message */
  errorMessage?: string;
}

/**
 * Session data interface
 */
export interface SessionData {
  /** Session ID */
  id: string;

  /** User ID */
  userId: string;

  /** Platform */
  platform: string;

  /** Session data */
  data: Record<string, unknown>;

  /** Created at */
  createdAt: number;

  /** Updated at */
  updatedAt: number;

  /** Expires at */
  expiresAt: number;
}

/**
 * Rate limit info
 */
export interface RateLimitInfo {
  /** Total requests in window */
  total: number;

  /** Remaining requests */
  remaining: number;

  /** Reset time (timestamp) */
  resetTime: number;

  /** Is limited */
  isLimited: boolean;

  /** Retry after (seconds) */
  retryAfter?: number;
}
