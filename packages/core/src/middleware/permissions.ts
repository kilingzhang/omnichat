/**
 * Permission Middleware
 *
 * Restricts access based on admin status or custom permission checks.
 */

import type { ContextMiddleware, PermissionMiddlewareConfig } from "./types.js";
import type { BaseContext } from "../context/types.js";
import type { Message } from "../models/message.js";

/**
 * Discord.js-like raw message structure for role checking
 */
interface DiscordRawMessage {
  member?: {
    roles?: {
      cache?: {
        has(roleId: string): boolean;
      };
    };
  };
}

/**
 * Message with Discord raw data
 */
interface MessageWithDiscordRaw extends Message {
  raw?: DiscordRawMessage;
}

/**
 * Create permission middleware
 */
export function createPermissionMiddleware(config: PermissionMiddlewareConfig = {}): ContextMiddleware {
  const {
    enabled = true,
    adminIds = [],
    adminRoleIds = [],
    isAdmin,
    deniedMessage = "⛔ You don't have permission to use this command.",
  } = config;

  if (!enabled) {
    return async (_ctx, next) => next();
  }

  // Default admin check
  const checkIsAdmin = async (ctx: BaseContext): Promise<boolean> => {
    // Use custom check if provided
    if (isAdmin) {
      return isAdmin(ctx);
    }

    // Check admin IDs
    if (adminIds.includes(ctx.from.id)) {
      return true;
    }

    // Check admin role IDs (Discord-specific)
    if (adminRoleIds.length > 0) {
      const message = ctx.message as MessageWithDiscordRaw | undefined;
      const raw = message?.raw;
      if (raw?.member?.roles?.cache) {
        // Discord.js format
        for (const roleId of adminRoleIds) {
          if (raw.member.roles.cache.has(roleId)) {
            return true;
          }
        }
      }
    }

    return false;
  };

  return async (ctx: BaseContext, next: () => Promise<void>) => {
    const hasPermission = await checkIsAdmin(ctx);

    if (!hasPermission) {
      await ctx.reply({ text: deniedMessage });
      return;
    }

    await next();
  };
}

/**
 * Create admin-only middleware
 * Shorthand for commands that require admin access
 */
export function adminOnly(adminIds: string[], deniedMessage?: string): ContextMiddleware {
  return createPermissionMiddleware({ adminIds, deniedMessage });
}

/**
 * Create role-based permission middleware (Discord)
 */
export function requireRoles(roleIds: string[], deniedMessage?: string): ContextMiddleware {
  return createPermissionMiddleware({ adminRoleIds: roleIds, deniedMessage });
}

/**
 * Create custom permission middleware
 */
export function requirePermission(
  check: (ctx: BaseContext) => boolean | Promise<boolean>,
  deniedMessage?: string
): ContextMiddleware {
  return createPermissionMiddleware({ isAdmin: check, deniedMessage });
}
