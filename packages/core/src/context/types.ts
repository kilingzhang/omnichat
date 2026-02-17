/**
 * Context Layer Types
 *
 * This module defines the unified message context abstraction
 * that provides a consistent API across different platforms.
 */

import type { Message, SendContent, SendOptions, SendResult, UnifiedEmbed, ChatInfo } from "../models/message.js";
import type { FullAdapter } from "../core/adapter.js";
import type { RateLimitInfo, SessionData } from "../middleware/types.js";

/**
 * User information in context
 */
export interface ContextUser {
  /** User ID */
  id: string;
  /** Display name */
  name: string;
  /** Username (handle) */
  username?: string;
  /** Avatar URL */
  avatar?: string;
  /** Whether user is a bot */
  isBot?: boolean;
}

/**
 * Media information in context
 */
export interface ContextMedia {
  /** Media type */
  type: "photo" | "video" | "audio" | "document" | "sticker" | "animation";
  /** Media URL */
  url?: string;
  /** File ID */
  fileId?: string;
  /** MIME type */
  mimeType?: string;
  /** File size in bytes */
  size?: number;
  /** Caption text */
  caption?: string;
}

/**
 * Chat information in context
 */
export interface ContextChat {
  /** Chat ID */
  id: string;
  /** Chat type */
  type: "private" | "group" | "supergroup" | "channel";
  /** Chat title (for groups/channels) */
  title?: string;
  /** Chat username */
  username?: string;
}

/**
 * Middleware context extension
 * Properties added by built-in middleware
 */
export interface MiddlewareContextExtension {
  // === Session Middleware ===

  /** Session data (populated by session middleware) */
  session?: Record<string, unknown>;

  /** Get session data (populated by session middleware) */
  getSession?: <T = Record<string, unknown>>() => T;

  /** Set session data (populated by session middleware) */
  setSession?: (data: Record<string, unknown>) => Promise<void>;

  /** Clear session data (populated by session middleware) */
  clearSession?: () => Promise<void>;

  // === Rate Limit Middleware ===

  /** Rate limit info (populated by rate limit middleware) */
  rateLimit?: RateLimitInfo;

  // === Auto-Save Media Middleware ===

  /** Path where media was saved (populated by auto-save-media middleware) */
  storagePath?: string;

  /** Storage key for saved media (populated by auto-save-media middleware) */
  storageKey?: string;

  /** Whether media was saved (populated by auto-save-media middleware) */
  mediaSaved?: boolean;
}

/**
 * Base context interface - platform agnostic
 */
export interface BaseContext {
  // === Core Properties ===

  /** Platform identifier */
  readonly platform: string;

  /** Message ID (platform-specific format) */
  readonly messageId: string;

  /** Chat ID */
  readonly chatId: string;

  /** Chat information */
  readonly chat?: ContextChat;

  /** Message sender */
  readonly from: ContextUser;

  /** Original message object */
  readonly message?: Message;

  /** Message text content (if text message) */
  readonly text?: string;

  /** Media content (if media message) */
  readonly media?: ContextMedia;

  /** Message timestamp */
  readonly timestamp: number;

  /** Whether this is a forwarded message */
  readonly isForwarded?: boolean;

  /** Whether this is a reply to another message */
  readonly isReply?: boolean;

  /** Reply-to message ID */
  readonly replyToId?: string;

  // === Core Methods ===

  /**
   * Reply to this message
   */
  reply(content: SendContent, options?: SendOptions): Promise<SendResult>;

  /**
   * Edit this message (if sent by bot)
   */
  edit(newContent: SendContent): Promise<SendResult>;

  /**
   * Delete this message
   */
  delete(): Promise<void>;

  /**
   * React to this message with emoji
   */
  react(emoji: string): Promise<void>;

  /**
   * Send typing indicator
   */
  typing(): Promise<void>;

  // === Convenience Methods ===

  /**
   * Send text message (shorthand for reply({ text }))
   */
  sendText(text: string, options?: SendOptions): Promise<SendResult>;

  /**
   * Send photo (shorthand for reply with media)
   */
  sendPhoto(url: string, caption?: string, options?: SendOptions): Promise<SendResult>;

  /**
   * Send unified embed message
   * Automatically falls back to plain text if adapter doesn't support embeds
   */
  sendEmbed(embed: UnifiedEmbed, options?: SendOptions): Promise<SendResult>;

  /**
   * Get unified chat information
   * Returns cached context info if adapter doesn't implement getChatInfo
   */
  getChatInfo(): Promise<ChatInfo>;

  // === Adapter Access ===

  /**
   * Get the underlying adapter
   */
  getAdapter(): FullAdapter;
}

/**
 * Extended context with middleware-added properties
 * Use this type when accessing middleware-populated properties
 */
export type ExtendedContext = BaseContext & MiddlewareContextExtension;

/**
 * Type guard to check if context has middleware extensions
 */
export function hasMiddlewareExtension(ctx: BaseContext): ctx is ExtendedContext {
  return true; // All contexts can have middleware extensions added
}

/**
 * Platform-specific context extensions
 */
export interface PlatformContext {
  // Marker interface - platforms implement their own
}

/**
 * Combined context type with platform extensions
 */
export type OmnichatContext = BaseContext & {
  /** Telegram-specific context (available when platform is telegram) */
  telegram?: TelegramContextExtension;

  /** Discord-specific context (available when platform is discord) */
  discord?: DiscordContextExtension;

  /** Slack-specific context (available when platform is slack) */
  slack?: SlackContextExtension;
};

/**
 * Telegram-specific context extension
 */
export interface TelegramContextExtension extends PlatformContext {
  /** Answer callback query */
  answerCallbackQuery(text?: string, showAlert?: boolean): Promise<void>;

  /** Edit inline keyboard */
  editInlineKeyboard(buttons: Array<Array<{ text: string; data: string }>>): Promise<SendResult>;

  /** Edit message caption */
  editCaption(caption: string): Promise<SendResult>;

  /** Send message with Dice effect */
  sendDice(emoji?: string): Promise<SendResult>;

  /** Telegram-specific: inline query data (if applicable) */
  readonly inlineQuery?: {
    id: string;
    query: string;
    offset: string;
  };

  /** Telegram-specific: callback query data (if applicable) */
  readonly callbackQuery?: {
    id: string;
    data?: string;
    gameShortName?: string;
  };

  /** Telegram-specific: forum topic info (if in forum) */
  readonly forumTopic?: {
    id: number;
    name: string;
  };
}

/**
 * Discord-specific context extension
 */
export interface DiscordContextExtension extends PlatformContext {
  /** Add roles to user */
  addRoles(roleIds: string | string[]): Promise<void>;

  /** Remove roles from user */
  removeRoles(roleIds: string | string[]): Promise<void>;

  /** Create a thread from this message */
  createThread(name: string): Promise<{ id: string; name: string }>;

  /** Send embed (unified API) */
  sendEmbed(embed: UnifiedEmbed): Promise<SendResult>;

  /** Pin this message */
  pin(): Promise<void>;

  /** Unpin this message */
  unpin(): Promise<void>;

  /** Discord-specific: interaction data (if slash command) */
  readonly interaction?: {
    id: string;
    token: string;
    commandName: string;
    options?: Record<string, unknown>;
  };

  /** Discord-specific: thread info (if in thread) */
  readonly thread?: {
    id: string;
    name: string;
    parentId: string;
  };
}

/**
 * Discord embed structure
 */
export interface DiscordEmbed {
  title?: string;
  description?: string;
  url?: string;
  color?: number;
  timestamp?: string;
  footer?: { text: string; iconUrl?: string };
  image?: { url: string };
  thumbnail?: { url: string };
  author?: { name: string; url?: string; iconUrl?: string };
  fields?: Array<{ name: string; value: string; inline?: boolean }>;
}

/**
 * Slack-specific context extension
 */
export interface SlackContextExtension extends PlatformContext {
  /** Send ephemeral message (only visible to user) */
  sendEphemeral(text: string): Promise<void>;

  /** Open modal */
  openModal(triggerId: string, view: SlackView): Promise<string>;

  /** Update message */
  updateMessage(text: string, blocks?: unknown[]): Promise<void>;

  /** Slack-specific: block kit blocks */
  readonly blocks?: unknown[];

  /** Slack-specific: channel info */
  readonly channel?: {
    id: string;
    name: string;
    isPrivate: boolean;
  };
}

/**
 * Slack view structure for modals
 */
export interface SlackView {
  type: "modal";
  title: { type: "plain_text"; text: string };
  blocks: unknown[];
  submit?: { type: "plain_text"; text: string };
  close?: { type: "plain_text"; text: string };
  privateMetadata?: string;
  callbackId?: string;
}

/**
 * Context factory function type
 */
export type ContextFactory<T extends BaseContext = OmnichatContext> = (
  adapter: FullAdapter,
  message: Message
) => T;
