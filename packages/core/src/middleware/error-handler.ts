/**
 * Error Handler Middleware
 *
 * Catches errors and provides configurable error handling.
 */

import type { ContextMiddleware, ErrorHandlerMiddlewareConfig } from "./types.js";
import type { BaseContext } from "../context/types.js";
import { Logger } from "../utils/logger.js";

const logger = new Logger("ErrorHandler");

/**
 * Create error handler middleware
 */
export function createErrorHandlerMiddleware(config: ErrorHandlerMiddlewareConfig = {}): ContextMiddleware {
  const {
    enabled = true,
    onError,
    logErrors = true,
    sendErrorMessage = true,
    errorMessage = "❌ An error occurred while processing your request.",
  } = config;

  if (!enabled) {
    return async (_ctx, next) => next();
  }

  return async (ctx: BaseContext, next: () => Promise<void>) => {
    try {
      await next();
    } catch (error) {
      const err = error as Error;

      // Log error
      if (logErrors) {
        logger.error(`Error processing message: ${err.message}`, {
          platform: ctx.platform,
          userId: ctx.from.id,
          messageId: ctx.messageId,
          stack: err.stack,
        });
      }

      // Custom error handler
      if (onError) {
        await onError(ctx, err);
        return;
      }

      // Send error message to user
      if (sendErrorMessage) {
        try {
          await ctx.reply({ text: errorMessage });
        } catch (replyError) {
          logger.error(`Failed to send error message: ${(replyError as Error).message}`);
        }
      }

      // Re-throw to allow upstream handling
      throw err;
    }
  };
}

/**
 * Create error boundary middleware with custom handler
 */
export function catchErrors(
  handler: (ctx: BaseContext, error: Error) => Promise<void> | void
): ContextMiddleware {
  return createErrorHandlerMiddleware({
    onError: handler,
    logErrors: false,
    sendErrorMessage: false,
  });
}
