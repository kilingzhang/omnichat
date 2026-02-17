/**
 * Filter Query Module
 *
 * Type-safe event filtering and routing system for omnichat.
 *
 * ## When to Use Filter Query vs Middleware?
 *
 * ### Use Filter Query for:
 * - **Message routing**: directing messages to specific handlers
 * - **Type-based dispatch**: text messages vs media vs commands
 * - **Platform-specific handlers**: Telegram-only, Discord-only logic
 * - **Conditional execution**: different handlers for different conditions
 *
 * ### Use Middleware for:
 * - **Cross-cutting concerns**: logging, error handling, authentication
 * - **Request processing**: rate limiting, session management
 * - **Global behavior**: applies to ALL messages
 *
 * ### Typical Flow:
 * ```
 * Incoming Message
 *      ↓
 * Middleware Chain (pre-processing)
 *      ↓
 * Filter Query Router (dispatch)
 *      ↓
 * Specific Handler (business logic)
 *      ↓
 * Middleware Chain (post-processing)
 * ```
 *
 * @example
 * ```typescript
 * import { createEventEmitter, filter } from '@omnichat/core/filter';
 *
 * const emitter = createEventEmitter();
 *
 * // Simple event handler
 * emitter.on('message:text', async (ctx) => {
 *   console.log('Text message:', ctx.text);
 * });
 *
 * // Filter query for specific conditions
 * emitter.filter()
 *   .platform('telegram')
 *   .textStartsWith('/hello')
 *   .do(async (ctx) => {
 *     await ctx.reply({ text: 'Hello!' });
 *   });
 *
 * // Command handler
 * emitter.filter('command')
 *   .command('start')
 *   .do(async (ctx) => {
 *     await ctx.reply({ text: 'Welcome!' });
 *   });
 *
 * // Platform-specific handler
 * emitter.filter()
 *   .platform('discord')
 *   .hasRole('admin')
 *   .do(async (ctx) => {
 *     // Admin-only Discord command
 *   });
 * ```
 */

// Types
export type {
  // Event Types
  BaseEventType,
  TelegramEventType,
  DiscordEventType,
  SlackEventType,
  EventType,

  // Filter Types
  FilterPredicate,
  FilterOptions,

  // Handler Types
  EventHandler,
  TypedEventHandler,
  TextMessageHandler,
  MediaMessageHandler,
  CommandHandler,

  // Filter Query
  FilterQuery,

  // Event Emitter
  EventListenerEntry,
  EventEmitter,
} from "./types.js";

// Type Guards
export {
  hasText,
  hasMedia,
  isPlatform,
  isPrivateChat,
  isGroupChat,
  isReply,
  isForward,
  parseEventType,
  isPlatformEvent,
  getEventPlatform,
  matchEventType,
} from "./types.js";

// Filter Query
export {
  filter,
  textFilter,
  mediaFilter,
  commandFilter,
  platformFilter,
  privateChatFilter,
  groupChatFilter,
  filters,
} from "./filter-query.js";

// Event Emitter
export {
  OmnichatEventEmitter,
  createEventEmitter,
  ExtendedEventEmitter,
  createExtendedEventEmitter,
} from "./event-emitter.js";
