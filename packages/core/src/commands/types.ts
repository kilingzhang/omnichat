/**
 * Command Registry Types
 * Type definitions for unified command management
 */

import type { OmnichatContext } from "../context/types.js";

// ============================================================================
// Command Option Types
// ============================================================================

/**
 * Command option type
 */
export type CommandOptionType =
  | "string"
  | "number"
  | "boolean"
  | "user"
  | "channel"
  | "role"
  | "mentionable"
  | "attachment";

/**
 * Command option choice
 */
export interface CommandOptionChoice {
  /** Display name for the choice */
  name: string;
  /** Actual value passed to handler */
  value: string | number;
}

/**
 * Unified command option
 */
export interface UnifiedCommandOption {
  /** Option name (lowercase, letters, numbers, underscores) */
  name: string;
  /** Option type */
  type: CommandOptionType;
  /** Option description (max 100 characters) */
  description: string;
  /** Whether the option is required */
  required?: boolean;
  /** Available choices for string/number types */
  choices?: CommandOptionChoice[];
  /** Minimum value for number types */
  minValue?: number;
  /** Maximum value for number types */
  maxValue?: number;
  /** Minimum length for string types */
  minLength?: number;
  /** Maximum length for string types */
  maxLength?: number;
  /** Autocomplete enabled (for Discord) */
  autocomplete?: boolean;
}

// ============================================================================
// Command Types
// ============================================================================

/**
 * Command context passed to handlers
 */
export interface CommandContext extends OmnichatContext {
  /** Parsed command name */
  command: string;
  /** Raw arguments string */
  args: string;
  /** Parsed arguments as array */
  argsArray: string[];
  /** Parsed options (key-value pairs) */
  options: Record<string, unknown>;
}

/**
 * Command handler function
 */
export type CommandHandler = (
  ctx: CommandContext
) => void | Promise<void>;

/**
 * Usage example for a command
 */
export interface CommandUsage {
  /** Example arguments */
  example: string;
  /** Description of what this example does */
  description?: string;
}

/**
 * Unified command definition
 */
export interface UnifiedCommand {
  /** Command name (lowercase, starts with letter, max 32 chars) */
  name: string;
  /** Command description (max 100 characters) */
  description: string;
  /** Command handler */
  handler: CommandHandler;
  /** Command options/parameters */
  options?: UnifiedCommandOption[];
  /** Command aliases */
  aliases?: string[];
  /** Category for grouping in help */
  category?: string;
  /** Usage examples */
  usage?: CommandUsage[];
  /** Cooldown in milliseconds */
  cooldown?: number;
  /** Required permissions */
  permissions?: string[];
  /** Platforms this command is available on (undefined = all) */
  platforms?: string[];
  /** Whether to hide from help */
  hidden?: boolean;
  /** Whether the command is NSFW only */
  nsfw?: boolean;
  /** Minimum arguments required */
  minArgs?: number;
  /** Maximum arguments allowed */
  maxArgs?: number;
  /** Custom validation function */
  validate?: (ctx: CommandContext) => boolean | string | Promise<boolean | string>;
}

// ============================================================================
// Registry Types
// ============================================================================

/**
 * Command registry options
 */
export interface CommandRegistryOptions {
  /** Command prefix (default: '/') */
  prefix?: string;
  /** Auto-register platform-specific commands */
  autoRegister?: boolean;
  /** Default cooldown in milliseconds */
  defaultCooldown?: number;
  /** Enable built-in help command */
  enableHelp?: boolean;
  /** Name of the help command (default: 'help') */
  helpCommandName?: string;
}

/**
 * Command registration result
 */
export interface CommandRegistrationResult {
  /** Whether registration was successful */
  success: boolean;
  /** Command name */
  name: string;
  /** Error message if failed */
  error?: string;
}

/**
 * Command validation error
 */
export class CommandValidationError extends Error {
  /** Command name that failed validation */
  readonly commandName: string;
  /** Field that failed validation */
  readonly field: string;

  constructor(commandName: string, field: string, message: string) {
    super(`Command validation error: ${message}`);
    this.name = "CommandValidationError";
    this.commandName = commandName;
    this.field = field;
  }
}

/**
 * Command execution result
 */
export interface CommandExecutionResult {
  /** Whether execution was successful */
  success: boolean;
  /** Command name */
  command: string;
  /** Error if execution failed */
  error?: Error;
  /** Execution time in milliseconds */
  duration?: number;
}

/**
 * Parsed command from message text
 */
export interface ParsedCommand {
  /** Command name (without prefix) */
  name: string;
  /** Raw arguments string */
  args: string;
  /** Parsed arguments array */
  argsArray: string[];
  /** Parsed options */
  options: Record<string, unknown>;
}

export type { CommandValidationError as ValidationError };
