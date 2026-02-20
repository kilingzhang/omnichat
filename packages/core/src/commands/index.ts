/**
 * Command Registry Module
 * Unified command management for cross-platform bots
 */

export { CommandRegistry } from "./registry.js";
export {
  CommandValidationError,
  type UnifiedCommand,
  type UnifiedCommandOption,
  type CommandOptionType,
  type CommandOptionChoice,
  type CommandContext,
  type CommandHandler,
  type CommandUsage,
  type CommandRegistryOptions,
  type CommandRegistrationResult,
  type CommandExecutionResult,
  type ParsedCommand,
} from "./types.js";

// Platform Adapters
export {
  TelegramCommandAdapter,
  DiscordCommandAdapter,
  UniversalCommandRouter,
  createTelegramAdapter,
  createDiscordAdapter,
  createCommandRouter,
  type TelegramBotCommand,
  type DiscordSlashCommand,
  type DiscordCommandOption,
  type ParsedCommandData,
} from "./platform-adapter.js";
