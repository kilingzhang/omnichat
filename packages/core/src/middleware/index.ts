/**
 * Middleware Module
 *
 * Provides a composable middleware system for message processing.
 *
 * ## Middleware vs Filter Query - When to Use Which?
 *
 * ### Use Middleware for:
 * - **Cross-cutting concerns**: logging, error handling, timing
 * - **Request processing**: rate limiting, authentication, sessions
 * - **Pre/post processing**: data transformation, caching
 * - **Global behavior**: applies to ALL messages regardless of type
 *
 * ### Use Filter Query for:
 * - **Message routing**: directing messages to specific handlers
 * - **Type-based handling**: text messages, media, commands
 * - **Platform-specific logic**: Telegram-only, Discord-only handlers
 * - **Conditional dispatch**: different handlers for different conditions
 *
 * ### Example Architecture:
 * ```
 * SDK → Middleware Chain → Filter Query Router → Specific Handlers
 *        [logging]              [textFilter]
 *        [rate-limit]           [commandFilter]
 *        [session]              [platformFilter]
 *        [error-handler]        [...]
 * ```
 *
 * @example
 * ```typescript
 * import { SDK } from "@omnichat/core";
 * import {
 *   createLoggingMiddleware,
 *   createRateLimitMiddleware,
 * } from "@omnichat/core";
 *
 * const sdk = new SDK({ adapters: {...} });
 *
 * // Register middleware (applies to ALL messages)
 * sdk.use(createLoggingMiddleware({ level: "debug" }));
 * sdk.use(createRateLimitMiddleware({ maxRequests: 10, windowMs: 60000 }));
 *
 * // Register context handler (receives processed messages)
 * sdk.onContext(async (ctx) => {
 *   // Handle message after middleware processing
 *   if (ctx.text?.startsWith("/")) {
 *     // Handle command
 *   }
 * });
 * ```
 */

// Types
export type {
  ContextMiddleware,
  MiddlewareConfig,
  LoggingMiddlewareConfig,
  RateLimitMiddlewareConfig,
  SessionMiddlewareConfig,
  I18nMiddlewareConfig,
  PermissionMiddlewareConfig,
  FilterMiddlewareConfig,
  TimingMiddlewareConfig,
  ErrorHandlerMiddlewareConfig,
  SessionData,
  RateLimitInfo,
} from "./types.js";

// Runner
export {
  MiddlewareRunner,
  createMiddlewareRunner,
  compose,
  when,
  forPlatforms,
  forChatTypes,
  timeout,
  errorBoundary,
} from "./runner.js";

// Built-in middlewares
export { createLoggingMiddleware } from "./logging.js";
export { createRateLimitMiddleware, createSlidingWindowRateLimitMiddleware, createRateLimitStore } from "./rate-limit.js";
export { createSessionMiddleware, getSession, setSession, clearSession, sessionStore, SessionStore } from "./session.js";
export { createPermissionMiddleware, adminOnly, requireRoles, requirePermission } from "./permissions.js";
export { createErrorHandlerMiddleware, catchErrors } from "./error-handler.js";

// Re-export existing middleware
export { createAutoSaveMediaMiddleware } from "./auto-save-media.js";
export type { AutoSaveMediaConfig } from "./auto-save-media.js";
