/**
 * Context Module
 *
 * Provides unified message context abstraction for cross-platform bot development.
 */

// Types
export type {
  BaseContext,
  ContextUser,
  ContextMedia,
  ContextChat,
  OmnichatContext,
  PlatformContext,
  TelegramContextExtension,
  DiscordContextExtension,
  SlackContextExtension,
  DiscordEmbed,
  SlackView,
  ContextFactory,
} from "./types.js";

// Base implementation
export { BaseContextImpl, createBaseContext } from "./base-context.js";

// Factory functions
export { createContext, registerContextCreator, extendContext } from "./factory.js";

// Platform-specific contexts
export { TelegramContextImpl, createTelegramContext, isTelegramContext } from "./telegram-context.js";
export { DiscordContextImpl, createDiscordContext, isDiscordContext } from "./discord-context.js";

// Platform registration (auto-registers on import)
export { registerPlatformContexts } from "./register.js";
