/**
 * Simple Bot Type Definitions
 */

import type { BaseContext, ExtendedContext, SDK, Message, Adapter } from "@omnichat/core";
import type { DiscordAdapter, DiscordModal, DiscordSelectMenu, DiscordEntitySelectMenu } from "@omnichat/discord";
import type { TelegramAdapter } from "@omnichat/telegram";

/**
 * Extended context with SDK access and middleware properties
 * SDK is attached by the bot manager during context handling
 */
export interface BotContext extends ExtendedContext {
  /** SDK instance for advanced operations */
  sdk: SDK;
}

// ============================================================================
// Bot Configuration Types
// ============================================================================

/** Telegram-specific bot configuration */
export interface TelegramBotConfig {
  apiToken?: string;
  polling?: boolean;
}

/** Discord-specific bot configuration */
export interface DiscordBotConfig {
  botToken?: string;
  clientId?: string;
  intents?: string[];
}

/** External bot configuration from environment */
export interface ExternalBotConfig {
  id: string;
  name?: string;
  platform: string;
  enabled?: boolean;
  telegram?: TelegramBotConfig;
  discord?: DiscordBotConfig;
}

/** Bot instance with SDK and adapter */
export interface BotInstance {
  id: string;
  name: string;
  sdk: SDK;
  adapter: Adapter;
  config: ExternalBotConfig;
}

// ============================================================================
// Adapter Internal Types (for platform-specific access)
// These interfaces define the internal structure of adapters for type-safe access
// to platform-specific properties that are not exposed through the public API.
// ============================================================================

/**
 * Telegram bot instance interface
 * Provides access to the underlying Telegram bot for platform-specific operations.
 */
export interface TelegramBotInternal {
  /** The underlying grammy/telegraf bot instance */
  bot: {
    getMe(): Promise<{ username?: string }>;
  };
}

/**
 * Discord client interface for internal access
 * Provides access to the underlying discord.js client for platform-specific operations.
 */
export interface DiscordClientInternal {
  /** The underlying discord.js client */
  client: {
    user: {
      id: string;
      username: string;
    } | null;
    guilds?: {
      cache: {
        values(): Iterable<{
          members: {
            cache: {
              get(id: string): { user: { bot: boolean; createDM(): Promise<void> } } | undefined;
            };
          };
        }>;
      };
    };
  };
  /** Register a handler for Discord interactions */
  onInteraction?: (handler: (interaction: unknown) => Promise<void>) => void;
}

/**
 * Type guard to check if an object has Telegram bot internal structure
 */
export function hasTelegramBotInternal(adapter: unknown): adapter is TelegramBotInternal {
  return typeof adapter === 'object' && adapter !== null && 'bot' in adapter;
}

/**
 * Type guard to check if an object has Discord client internal structure
 */
export function hasDiscordClientInternal(adapter: unknown): adapter is DiscordClientInternal {
  return typeof adapter === 'object' && adapter !== null && 'client' in adapter;
}

/**
 * Discord client with guild access for DM channel creation
 * Extended interface for internal adapter access when creating DM channels.
 */
export interface DiscordClientWithGuilds {
  client: {
    guilds: {
      cache: {
        values(): Iterable<{
          members: {
            cache: {
              get(id: string): { user: { bot: boolean; createDM(): Promise<void> } } | undefined;
            };
          };
        }>;
      };
    };
  };
}

/**
 * Type guard to check if adapter has guild access for DM channel creation
 */
export function hasDiscordGuildAccess(adapter: unknown): adapter is DiscordClientWithGuilds {
  return (
    typeof adapter === 'object' &&
    adapter !== null &&
    'client' in adapter &&
    typeof (adapter as DiscordClientWithGuilds).client?.guilds?.cache?.values === 'function'
  );
}

/**
 * Get SDK from context (type-safe helper)
 */
export function getSDK(ctx: BaseContext): SDK {
  return (ctx as BotContext).sdk;
}

// ============================================================================
// Platform-Specific Types
// ============================================================================

// Re-export Discord types for convenience
export type { DiscordModal, DiscordSelectMenu, DiscordEntitySelectMenu };

/**
 * Raw discord.js interaction object (has reply, editReply, etc.)
 * This is the native discord.js interaction, not our wrapper type.
 */
export interface DiscordRawInteraction {
  id: string;
  replied: boolean;
  deferred: boolean;
  reply(options: { content: string; ephemeral?: boolean }): Promise<void>;
  editReply(options: { content: string }): Promise<void>;
  followUp(options: { content: string; ephemeral?: boolean }): Promise<void>;
  showModal(modal: unknown): Promise<void>;
}

/**
 * Message with raw platform data
 */
export interface MessageWithRaw extends Message {
  /** Raw platform-specific interaction/callback object */
  raw?: DiscordRawInteraction | unknown;
}

/**
 * Get Discord adapter with full type information
 * Note: Type casting is required here because SDK.getAdapter returns a generic
 * Adapter type. The Discord-specific methods are only available on DiscordAdapter.
 * This is safe when called after verifying the platform is Discord.
 */
export function getDiscordAdapter(sdk: SDK): DiscordAdapter | undefined {
  return sdk.getAdapter("discord") as unknown as DiscordAdapter | undefined;
}

/**
 * Get Telegram adapter with full type information
 * Note: Type casting is required here because SDK.getAdapter returns a generic
 * Adapter type. The Telegram-specific methods are only available on TelegramAdapter.
 * This is safe when called after verifying the platform is Telegram.
 */
export function getTelegramAdapter(sdk: SDK): TelegramAdapter | undefined {
  return sdk.getAdapter("telegram") as unknown as TelegramAdapter | undefined;
}

/**
 * Get raw interaction from message (type-safe helper)
 */
export function getRawInteraction(message: Message): DiscordRawInteraction | undefined {
  return (message as MessageWithRaw).raw as DiscordRawInteraction | undefined;
}

/**
 * Command handler interface using Context API
 */
export interface CommandHandler {
  description: string;
  usage?: string;
  handler: (ctx: BaseContext) => Promise<void>;
}

/**
 * Command registry type
 */
export type CommandRegistry = Record<string, CommandHandler>;

/**
 * Button callback data
 */
export type ButtonCallbackData = "info" | "cancel" | "help" | string;

/**
 * Keyboard button text
 */
export type KeyboardButton = "👍 Yes" | "👎 No" | "❓ Help" | string;
