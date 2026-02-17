/**
 * Filter Query Types
 *
 * Type-safe event filtering system for omnichat.
 * Provides a unified way to filter and route messages based on
 * message type, platform, content, and other criteria.
 */

import type { BaseContext, OmnichatContext } from "../context/types.js";

// ============================================================================
// Event Types
// ============================================================================

/**
 * Base message event types (platform-agnostic)
 */
export type BaseEventType =
  | "message" // Any message
  | "message:text" // Text message
  | "message:media" // Media message (photo, video, etc.)
  | "message:photo" // Photo message
  | "message:video" // Video message
  | "message:audio" // Audio message
  | "message:voice" // Voice message
  | "message:document" // Document/file message
  | "message:sticker" // Sticker message
  | "message:animation" // GIF/animation message
  | "message:poll" // Poll message
  | "message:location" // Location message
  | "message:contact" // Contact message
  | "message:edited" // Edited message
  | "message:forward" // Forwarded message
  | "message:reply" // Message that is a reply
  | "command" // Command message (starts with /)
  | "callback" // Button callback
  | "inline_query" // Inline query (Telegram)
  | "typing" // Typing indicator
  | "chat_member" // Chat member update
  | "chat_join_request"; // Chat join request

/**
 * Telegram-specific event types
 */
export type TelegramEventType =
  | "telegram:inline_query"
  | "telegram:callback_query"
  | "telegram:chosen_inline_result"
  | "telegram:shipping_query"
  | "telegram:pre_checkout_query"
  | "telegram:poll"
  | "telegram:poll_answer"
  | "telegram:my_chat_member"
  | "telegram:chat_member"
  | "telegram:chat_join_request"
  | "telegram:message_reaction"
  | "telegram:message_reaction_count"
  | "telegram:chat_boost"
  | "telegram:removed_chat_boost"
  | "telegram:business_connection"
  | "telegram:business_message"
  | "telegram:edited_business_message"
  | "telegram:deleted_business_messages";

/**
 * Discord-specific event types
 */
export type DiscordEventType =
  | "discord:slash_command"
  | "discord:button_click"
  | "discord:select_menu"
  | "discord:modal_submit"
  | "discord:voice_state_update"
  | "discord:guild_member_add"
  | "discord:guild_member_remove"
  | "discord:guild_member_update"
  | "discord:reaction_add"
  | "discord:reaction_remove"
  | "discord:thread_create"
  | "discord:thread_delete"
  | "discord:thread_update"
  | "discord:interaction";

/**
 * Slack-specific event types
 */
export type SlackEventType =
  | "slack:slash_command"
  | "slack:button_click"
  | "slack:select_menu"
  | "slack:modal_submit"
  | "slack:app_mention"
  | "slack:reaction_added"
  | "slack:reaction_removed"
  | "slack:channel_created"
  | "slack:channel_deleted"
  | "slack:team_join"
  | "slack:member_left_channel";

/**
 * All event types
 */
export type EventType =
  | BaseEventType
  | TelegramEventType
  | DiscordEventType
  | SlackEventType
  | string; // Allow custom event types

// ============================================================================
// Filter Predicates
// ============================================================================

/**
 * Filter predicate function
 * Returns true if the context matches the filter criteria
 */
export type FilterPredicate<T extends BaseContext = OmnichatContext> = (
  ctx: T
) => boolean | Promise<boolean>;

/**
 * Filter options for creating filters
 */
export interface FilterOptions {
  /** Platform filter (single or multiple platforms) */
  platform?: string | string[];

  /** Chat type filter */
  chatType?: "private" | "group" | "supergroup" | "channel" | string[];

  /** User ID filter */
  userId?: string | string[];

  /** Chat ID filter */
  chatId?: string | string[];

  /** Custom predicate function */
  custom?: FilterPredicate;

  /** Invert the filter (match if criteria NOT met) */
  invert?: boolean;
}

// ============================================================================
// Event Handler Types
// ============================================================================

/**
 * Generic event handler function
 */
export type EventHandler<T extends BaseContext = OmnichatContext> = (
  ctx: T
) => void | Promise<void>;

/**
 * Typed event handler that narrows context type
 */
export type TypedEventHandler<
  T extends BaseContext = OmnichatContext
> = EventHandler<T>;

/**
 * Text message handler (ctx.text is guaranteed to exist)
 */
export type TextMessageHandler = (
  ctx: OmnichatContext & { text: string }
) => void | Promise<void>;

/**
 * Media message handler (ctx.media is guaranteed to exist)
 */
export type MediaMessageHandler = (
  ctx: OmnichatContext & { media: NonNullable<OmnichatContext["media"]> }
) => void | Promise<void>;

/**
 * Command handler
 */
export type CommandHandler = (
  ctx: OmnichatContext & { text: string; command: string; args: string }
) => void | Promise<void>;

// ============================================================================
// Filter Query Builder
// ============================================================================

/**
 * Filter query builder interface
 * Provides a fluent API for constructing filters
 */
export interface FilterQuery<T extends BaseContext = OmnichatContext> {
  /** Filter by platform */
  platform(platform: string | string[]): FilterQuery<T>;

  /** Filter by chat type */
  chatType(type: string | string[]): FilterQuery<T>;

  /** Filter by user ID */
  user(userId: string | string[]): FilterQuery<T>;

  /** Filter by chat ID */
  chat(chatId: string | string[]): FilterQuery<T>;

  /** Filter by text content (regex or string) */
  text(pattern: string | RegExp): FilterQuery<T>;

  /** Filter by text matching exactly */
  textExact(text: string): FilterQuery<T>;

  /** Filter by text starting with */
  textStartsWith(prefix: string): FilterQuery<T>;

  /** Filter by text ending with */
  textEndsWith(suffix: string): FilterQuery<T>;

  /** Filter by text containing */
  textContains(substring: string): FilterQuery<T>;

  /** Filter by command (starts with /) */
  command(command: string): FilterQuery<T>;

  /** Filter by command with any prefix */
  commandAny(prefixes?: string[]): FilterQuery<T>;

  /** Filter by regex pattern */
  regex(pattern: RegExp): FilterQuery<T>;

  /** Filter by media type */
  mediaType(type: string | string[]): FilterQuery<T>;

  /** Filter by custom predicate */
  where(predicate: FilterPredicate<T>): FilterQuery<T>;

  /** Combine with AND logic */
  and(...filters: FilterQuery<T>[]): FilterQuery<T>;

  /** Combine with OR logic */
  or(...filters: FilterQuery<T>[]): FilterQuery<T>;

  /** Invert the filter */
  not(): FilterQuery<T>;

  /** Get the filter predicate */
  build(): FilterPredicate<T>;

  /** Register handler for this filter */
  do(handler: EventHandler<T>): void;

  /** Get the event type for this filter (internal use) */
  getEventType?(): EventType | undefined;
}

// ============================================================================
// Event Emitter Types
// ============================================================================

/**
 * Event listener entry
 */
export interface EventListenerEntry<T extends BaseContext = OmnichatContext> {
  /** Event type to listen for */
  event: EventType;

  /** Filter predicate (optional) */
  filter?: FilterPredicate<T>;

  /** Handler function */
  handler: EventHandler<T>;

  /** Whether to run once only */
  once?: boolean;

  /** Priority (lower = higher priority) */
  priority?: number;
}

/**
 * Event emitter interface
 */
export interface EventEmitter<T extends BaseContext = OmnichatContext> {
  /** Register event handler */
  on<E extends EventType>(
    event: E,
    handler: TypedEventHandler<T>,
    options?: { filter?: FilterPredicate<T>; priority?: number }
  ): void;

  /** Register one-time event handler */
  once<E extends EventType>(
    event: E,
    handler: TypedEventHandler<T>,
    options?: { filter?: FilterPredicate<T>; priority?: number }
  ): void;

  /** Remove event handler */
  off<E extends EventType>(event: E, handler: TypedEventHandler<T>): void;

  /** Emit event */
  emit(event: EventType, ctx: T): Promise<void>;

  /** Create filter query */
  filter(): FilterQuery<T>;

  /** Create filter query for specific event */
  filter<E extends EventType>(event: E): FilterQuery<T>;
}

// ============================================================================
// Type Guards
// ============================================================================

/**
 * Type guard to check if context has text
 */
export function hasText(ctx: BaseContext): ctx is BaseContext & { text: string } {
  return typeof ctx.text === "string" && ctx.text.length > 0;
}

/**
 * Type guard to check if context has media
 */
export function hasMedia(
  ctx: BaseContext
): ctx is BaseContext & { media: NonNullable<BaseContext["media"]> } {
  return ctx.media !== undefined && ctx.media !== null;
}

/**
 * Type guard to check if context is from a specific platform
 */
export function isPlatform<T extends BaseContext>(
  ctx: BaseContext,
  platform: string
): ctx is T {
  return ctx.platform === platform;
}

/**
 * Type guard to check if context is a private chat
 */
export function isPrivateChat(ctx: BaseContext): boolean {
  return ctx.chat?.type === "private";
}

/**
 * Type guard to check if context is a group chat
 */
export function isGroupChat(ctx: BaseContext): boolean {
  return ctx.chat?.type === "group" || ctx.chat?.type === "supergroup";
}

/**
 * Type guard to check if context is a reply
 */
export function isReply(ctx: BaseContext): ctx is BaseContext & { replyToId: string } {
  return ctx.isReply === true && ctx.replyToId !== undefined;
}

/**
 * Type guard to check if context is forwarded
 */
export function isForward(ctx: BaseContext): ctx is BaseContext & { isForwarded: true } {
  return ctx.isForwarded === true;
}

// ============================================================================
// Event Type Helpers
// ============================================================================

/**
 * Parse event type string into components
 */
export function parseEventType(eventType: EventType): {
  platform?: string;
  category: string;
  subcategory?: string;
} {
  const parts = eventType.split(":");

  if (parts.length === 1) {
    // Base event type without colon (e.g., "message", "command")
    return { category: parts[0] };
  }

  if (parts.length === 2) {
    // Could be "message:text" or "telegram:inline_query"
    const [first, second] = parts;

    // Check if it's a platform-specific event
    if (["telegram", "discord", "slack"].includes(first)) {
      return { platform: first, category: second };
    }

    // It's a base event with subcategory (e.g., "message:text")
    return { category: first, subcategory: second };
  }

  // Extended format (e.g., "telegram:message:edited")
  const [platform, category, subcategory] = parts;
  return { platform, category, subcategory };
}

/**
 * Check if event type is platform-specific
 */
export function isPlatformEvent(eventType: EventType): boolean {
  return eventType.includes(":") && !eventType.startsWith("message:");
}

/**
 * Get platform from event type
 */
export function getEventPlatform(eventType: EventType): string | undefined {
  if (isPlatformEvent(eventType)) {
    return eventType.split(":")[0];
  }
  return undefined;
}

/**
 * Match event type against pattern
 */
export function matchEventType(eventType: EventType, pattern: EventType): boolean {
  // Exact match
  if (eventType === pattern) return true;

  // Wildcard match (e.g., "message:*" matches "message:text")
  if (pattern.endsWith(":*")) {
    const prefix = pattern.slice(0, -1);
    return eventType.startsWith(prefix);
  }

  // Platform wildcard (e.g., "telegram:*" matches all telegram events)
  if (pattern.includes(":*")) {
    const [platform] = pattern.split(":");
    return eventType.startsWith(`${platform}:`);
  }

  return false;
}
