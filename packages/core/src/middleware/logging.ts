/**
 * Logging Middleware
 *
 * Logs incoming messages with configurable detail level.
 */

import type { ContextMiddleware, LoggingMiddlewareConfig } from "./types.js";
import type { BaseContext } from "../context/types.js";
import { Logger } from "../utils/logger.js";

const defaultLogger = new Logger("Middleware");

/**
 * Create logging middleware
 */
export function createLoggingMiddleware(config: LoggingMiddlewareConfig = {}): ContextMiddleware {
  const {
    enabled = true,
    level = "info",
    includeContent = true,
    includeUser = true,
    includeTimestamp = true,
    logFn,
    platforms = [],
  } = config;

  if (!enabled) {
    return async (_ctx, next) => next();
  }

  const logLevels: Record<string, number> = {
    debug: 0,
    info: 1,
    warn: 2,
    error: 3,
  };

  const shouldLog = (lvl: string): boolean => {
    return (logLevels[lvl] ?? 1) >= (logLevels[level] ?? 1);
  };

  const log = (lvl: string, message: string, data?: Record<string, unknown>) => {
    if (!shouldLog(lvl)) return;

    if (logFn) {
      logFn(lvl, message, data);
    } else {
      switch (lvl) {
        case "debug":
          defaultLogger.debug(message, data);
          break;
        case "info":
          defaultLogger.info(message, data);
          break;
        case "warn":
          defaultLogger.warn(message, data);
          break;
        case "error":
          defaultLogger.error(message, data);
          break;
        default:
          defaultLogger.info(message, data);
      }
    }
  };

  return async (ctx: BaseContext, next: () => Promise<void>) => {
    // Skip if platform filter is set and doesn't match
    if (platforms.length > 0 && !platforms.includes(ctx.platform)) {
      await next();
      return;
    }

    const startTime = Date.now();
    const timestamp = includeTimestamp ? new Date().toISOString() : undefined;

    // Build log data
    const logData: Record<string, unknown> = {
      platform: ctx.platform,
    };

    if (includeTimestamp) {
      logData.timestamp = timestamp;
    }

    if (includeUser) {
      logData.user = {
        id: ctx.from.id,
        name: ctx.from.name,
        username: ctx.from.username,
      };
      logData.chat = ctx.chatId;
    }

    if (includeContent) {
      logData.messageId = ctx.messageId;
      logData.text = ctx.text?.substring(0, 100);
      if (ctx.media) {
        logData.media = {
          type: ctx.media.type,
          url: ctx.media.url?.substring(0, 50),
        };
      }
    }

    log("info", `📨 Incoming message from ${ctx.from.name || ctx.from.id}`, logData);

    try {
      await next();

      const duration = Date.now() - startTime;
      log("debug", `✅ Message processed`, { ...logData, duration: `${duration}ms` });
    } catch (error) {
      const duration = Date.now() - startTime;
      log("error", `❌ Error processing message`, {
        ...logData,
        duration: `${duration}ms`,
        error: (error as Error).message,
      });
      throw error;
    }
  };
}
