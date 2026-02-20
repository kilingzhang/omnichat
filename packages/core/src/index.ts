// Core
export { SDK } from "./core/sdk.js";
export type { SDKOptions, AdapterInitializer, ContextCallback } from "./core/sdk.js";

// Adapters
export type {
  Adapter,
  AdapterConfig,
  TelegramConfig,
  DiscordConfig,
  SlackConfig,
  WeChatConfig,
  DingTalkConfig,
  FeishuConfig,
  PlatformConfigMap,
  ConversationAdapter,
  InteractionAdapter,
  DiscoveryAdapter,
  ManagementAdapter,
  FileAdapter,
  AdvancedAdapter,
  FullAdapter,
  PollInput,
  PollResult,
  ChatAction,
  FileInfo,
  DownloadOptions,
  DownloadResult,
  UploadOptions,
  UploadResult,
} from "./core/adapter.js";
export {
  BaseAdapter,
  type EventHandlerRecord,
  type AdapterConstructor,
} from "./core/base-adapter.js";

// Constants
export {
  PLATFORMS,
  PLATFORM_NAMES,
  PLATFORM_ICONS,
  isValidPlatform,
  getPlatformInfo,
  type PlatformType,
} from "./constants/platforms.js";
export {
  DISCORD_LIMITS,
  TELEGRAM_LIMITS,
  BOT_LIMITS,
  TIME_MS,
  hoursToMs,
  minutesToMs,
  secondsToMs,
} from "./constants/limits.js";

// Models
export type {
  Platform,
  MessageType,
  MediaType,
  TargetType,
  Button,
  EmbedField,
  EmbedFooter,
  EmbedAuthor,
  EmbedImage,
  UnifiedEmbed,
  ChatInfo,
  ThreadInfo,
  ReplyReference,
  Participant,
  MessageContent,
  Message,
  SendContent,
  SendOptions,
  SendResult,
  InlineQuery,
  InlineResult,
  InlineQueryResponse,
} from "./models/message.js";

export type {
  Capabilities,
  BaseCapabilities,
  ConversationCapabilities,
  InteractionCapabilities,
  DiscoveryCapabilities,
  ManagementCapabilities,
  AdvancedCapabilities,
} from "./models/capabilities.js";
export { defaultCapabilities, mergeCapabilities, hasCapability } from "./models/capabilities.js";

// Context
export type {
  BaseContext,
  ContextUser,
  ContextMedia,
  ContextChat,
  OmnichatContext,
  ExtendedContext,
  MiddlewareContextExtension,
  PlatformContext,
  TelegramContextExtension,
  DiscordContextExtension,
  SlackContextExtension,
  DiscordEmbed,
  SlackView,
  ContextFactory,
} from "./context/types.js";
export { BaseContextImpl, createBaseContext } from "./context/base-context.js";
export { createContext, registerContextCreator, extendContext } from "./context/factory.js";
export { TelegramContextImpl, createTelegramContext, isTelegramContext } from "./context/telegram-context.js";
export { DiscordContextImpl, createDiscordContext, isDiscordContext } from "./context/discord-context.js";
export { registerPlatformContexts } from "./context/register.js";

// Errors
export {
  SDKError,
  ErrorCode,
  type ErrorContext,
  AdapterNotFoundError,
  AdapterNotInitializedError,
  CapabilityNotSupportedError,
  ConfigurationError,
  APICallError,
  NetworkError,
  RateLimitError,
  AuthenticationError,
  PermissionError,
  ValidationError,
  MessageNotFoundError,
  ChatNotFoundError,
  UserNotFoundError,
  FileTooLargeError,
  InvalidMediaError,
  isSDKError,
  isErrorCode,
  wrapError,
} from "./errors/index.js";

// Utils
export { Logger, LogLevel, setGlobalLogLevel, getGlobalLogLevel, getLoggerConfig } from "./utils/logger.js";
export {
  parseMessageId,
  validateRequired,
  validateAtLeastOne,
  safeExecute,
  truncateText,
  formatError,
} from "./utils/adapter-utils.js";
export { SimpleCache, createCache } from "./utils/cache.js";
export {
  validateConfig,
  validateWithSchema,
  TelegramConfigSchema,
  DiscordConfigSchema,
  SlackConfigSchema,
  PlatformConfigSchemas,
  type ConfigPlatform,
  type InferConfigType,
} from "./utils/config-validator.js";
export {
  withRetry,
  delay,
  isRateLimitError,
  extractRetryAfter,
  TokenBucket,
  withRateLimit,
  type RetryOptions,
} from "./utils/rate-limit.js";
export { RequestQueue, createQueue } from "./utils/queue.js";
export {
  CircuitBreaker,
  CircuitBreakerState,
  resilientExecute,
  withResilience,
  type CircuitBreakerOptions,
  type ResilientOptions,
} from "./utils/resilient.js";

// Storage
export type {
  Storage,
  StorageConfig,
  StorageMetadata,
  StorageResult,
} from "./storage/storage.js";
export { StorageManager, LocalFileStorage } from "./storage/index.js";

// Middleware
export { createAutoSaveMediaMiddleware } from "./middleware/auto-save-media.js";
export type { AutoSaveMediaConfig } from "./middleware/auto-save-media.js";
export {
  MiddlewareRunner,
  createMiddlewareRunner,
  compose,
  when,
  forPlatforms,
  forChatTypes,
  timeout,
  errorBoundary,
  createLoggingMiddleware,
  createRateLimitMiddleware,
  createSlidingWindowRateLimitMiddleware,
  createSessionMiddleware,
  createPermissionMiddleware,
  adminOnly,
  requireRoles,
  requirePermission,
  createErrorHandlerMiddleware,
  catchErrors,
} from "./middleware/index.js";
export type {
  ContextMiddleware,
  MiddlewareConfig,
  LoggingMiddlewareConfig,
  RateLimitMiddlewareConfig,
  SessionMiddlewareConfig,
  PermissionMiddlewareConfig,
  ErrorHandlerMiddlewareConfig,
  SessionData,
  RateLimitInfo,
} from "./middleware/index.js";

// Universal Features
export type {
  UniversalComponent,
  UniversalButtonType,
  ComponentStyle,
  SelectOption,
  UniversalInteractiveElements,
  ComponentLayout,
  Mention,
  MentionType,
  Attachment,
  AttachmentType,
  Embed,
  UniversalSendContent,
  PlatformSpecificOptions,
  TelegramOptions,
  DiscordOptions,
  SlackOptions,
  CommandParameter,
  CommandParameterType,
  UniversalCommand,
  CommandContext,
  SearchResult,
  SearchResultType,
  UniversalSearch,
  UserManagement,
  UserManagementAction,
  PermissionSet,
  UniversalInviteOptions,
  UniversalInviteResult,
  ReferralParams,
  EmbeddedUI,
  EmbeddedUIType,
  EmbeddedUISize,
  Thread,
  ThreadMessage,
  FeatureCapability,
  PlatformFeatureMatrix,
} from "./models/universal-features.js";
export {
  UniversalFeatureRegistry,
} from "./models/universal-features.js";

// Feature Adapters
export {
  BaseFeatureAdapter,
  TelegramButtonAdapter,
  DiscordButtonAdapter,
  SlackButtonAdapter,
  ComponentTransformer,
} from "./utils/feature-adapter.js";
export type {
  PlatformAdapter,
  AdapterTransformation,
} from "./models/universal-features.js";

// Standard Types
export type {
  Result,
  PaginationOptions,
  InviteOptions,
  InviteResult,
  PinOptions,
  MemberInfo,
  ModerationOptions,
  MuteOptions,
  ChatSettingsOptions,
  PlatformFeatureSupport,
} from "./models/unified-adapter.js";
export {
  getDefaultFeatureSupport,
  inviteOptionsToDiscord,
  inviteOptionsToTelegram,
} from "./models/unified-adapter.js";

// Filter Query
export type {
  BaseEventType,
  TelegramEventType,
  DiscordEventType,
  SlackEventType,
  EventType,
  FilterPredicate,
  FilterOptions,
  EventHandler,
  TypedEventHandler,
  TextMessageHandler,
  MediaMessageHandler,
  CommandHandler,
  FilterQuery,
  EventListenerEntry,
  EventEmitter,
} from "./filter/index.js";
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
  filter,
  textFilter,
  mediaFilter,
  commandFilter,
  platformFilter,
  privateChatFilter,
  groupChatFilter,
  filters,
  OmnichatEventEmitter,
  createEventEmitter,
  ExtendedEventEmitter,
  createExtendedEventEmitter,
} from "./filter/index.js";

// Command Registry
export { CommandRegistry } from "./commands/index.js";
export {
  CommandValidationError,
  TelegramCommandAdapter,
  DiscordCommandAdapter,
  UniversalCommandRouter,
  createTelegramAdapter,
  createDiscordAdapter,
  createCommandRouter,
  type UnifiedCommand,
  type UnifiedCommandOption,
  type CommandOptionType,
  type CommandOptionChoice,
  type CommandContext as RegistryCommandContext,
  type CommandHandler as RegistryCommandHandler,
  type CommandUsage,
  type CommandRegistryOptions,
  type CommandRegistrationResult,
  type CommandExecutionResult,
  type ParsedCommand,
  type TelegramBotCommand,
  type DiscordSlashCommand,
  type DiscordCommandOption,
  type ParsedCommandData,
} from "./commands/index.js";

// Interactions
export {
  InteractionRegistry,
  ResponseBuilder,
  ButtonBuilder,
  SelectMenuBuilder,
  createInteractionRegistry,
  response,
  button,
  selectMenu,
  INTERACTION_CAPABILITIES,
} from "./interactions/index.js";
export type {
  ButtonStyle,
  UnifiedButton,
  ButtonRow,
  InteractionSelectOption,
  SelectMenuType,
  UnifiedSelectMenu,
  TextInputStyle,
  ModalTextInput,
  UnifiedModal,
  InteractionType,
  InteractionContext,
  ButtonInteractionContext,
  SelectInteractionContext,
  ModalInteractionContext,
  AnyInteractionContext,
  InteractionReplyContent,
  InteractionEmbed,
  InteractionHandler,
  InteractionFilter,
  InteractionRegistrationOptions,
  InteractionPlatform,
} from "./interactions/index.js";
