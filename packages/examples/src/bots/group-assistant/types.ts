/**
 * Simple Bot Type Definitions
 */

import type { BaseContext, ExtendedContext, SDK, Message } from "@omnichat/core";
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
 */
export function getDiscordAdapter(sdk: SDK): DiscordAdapter | undefined {
  return sdk.getAdapter("discord") as unknown as DiscordAdapter | undefined;
}

/**
 * Get Telegram adapter with full type information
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
