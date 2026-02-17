/**
 * Context Factory
 *
 * Creates the appropriate context type based on the platform.
 */

import type { Message } from "../models/message.js";
import type { FullAdapter } from "../core/adapter.js";
import type { OmnichatContext, BaseContext } from "./types.js";
import { BaseContextImpl, createBaseContext } from "./base-context.js";

/**
 * Platform context creators registry
 *
 * Platforms can register their custom context creators here.
 */
const contextCreators = new Map<string, ContextCreator>();

/**
 * Context creator function type
 */
type ContextCreator = (adapter: FullAdapter, message: Message) => BaseContext;

/**
 * Register a custom context creator for a platform
 */
export function registerContextCreator(platform: string, creator: ContextCreator): void {
  contextCreators.set(platform, creator);
}

/**
 * Create a context object for a message
 *
 * This factory function creates the appropriate context type based on
 * the platform. If no custom creator is registered, it falls back to
 * the base context.
 *
 * @param adapter - The adapter that received the message
 * @param message - The message to create context for
 * @returns A context object (may include platform-specific extensions)
 */
export function createContext(adapter: FullAdapter, message: Message): OmnichatContext {
  const platform = message.platform;

  // Check if there's a custom creator for this platform
  const creator = contextCreators.get(platform);
  if (creator) {
    return creator(adapter, message) as OmnichatContext;
  }

  // Fall back to base context
  return createBaseContext(adapter, message) as OmnichatContext;
}

/**
 * Create a context with platform extensions
 *
 * This helper function wraps a base context with platform-specific extensions.
 *
 * @param baseContext - The base context to extend
 * @param extensions - Platform-specific extensions
 * @returns Extended context
 */
export function extendContext<T extends BaseContext, E extends object>(
  baseContext: T,
  extensions: E
): T & E {
  return Object.assign(baseContext, extensions);
}
