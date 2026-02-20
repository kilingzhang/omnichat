/**
 * Platform Command Adapters
 * Bridge unified Command Registry to platform-specific command systems
 */

import type {
  UnifiedCommand,
  UnifiedCommandOption,
  CommandRegistryOptions,
} from "./types.js";

// ============================================================================
// Platform Command Mapping Types
// ============================================================================

/**
 * Telegram bot command format
 */
export interface TelegramBotCommand {
  command: string;
  description: string;
}

/**
 * Discord slash command format
 */
export interface DiscordSlashCommand {
  name: string;
  description: string;
  type?: "ChatInput" | "User" | "Message";
  options?: DiscordCommandOption[];
  dm_permission?: boolean;
  default_member_permissions?: string | null;
  nsfw?: boolean;
}

/**
 * Discord command option format
 */
export interface DiscordCommandOption {
  name: string;
  description: string;
  type:
    | "String"
    | "Integer"
    | "Boolean"
    | "User"
    | "Channel"
    | "Role"
    | "Mentionable"
    | "Number"
    | "Attachment";
  required?: boolean;
  choices?: Array<{ name: string; value: string | number }>;
  min_value?: number;
  max_value?: number;
  min_length?: number;
  max_length?: number;
  autocomplete?: boolean;
}

/**
 * Parsed command data (platform-agnostic)
 */
export interface ParsedCommandData {
  /** Command name (without prefix) */
  name: string;
  /** Raw arguments string */
  args: string;
  /** Parsed arguments array */
  argsArray: string[];
  /** Parsed options (key-value pairs) */
  options: Record<string, unknown>;
}

// ============================================================================
// Telegram Command Adapter
// ============================================================================

/**
 * Adapter for Telegram bot commands
 */
export class TelegramCommandAdapter {
  /**
   * Convert unified commands to Telegram format
   */
  static toTelegramCommands(commands: UnifiedCommand[]): TelegramBotCommand[] {
    return commands
      .filter(cmd => !cmd.hidden)
      .filter(cmd => !cmd.platforms || cmd.platforms.includes("telegram"))
      .map(cmd => ({
        command: cmd.name,
        description: cmd.description,
      }));
  }

  /**
   * Parse Telegram message text into command data
   */
  static parseCommandText(
    text: string,
    prefix: string = "/"
  ): ParsedCommandData | null {
    const trimmed = text.trim();
    if (!trimmed.startsWith(prefix)) {
      return null;
    }

    const withoutPrefix = trimmed.slice(prefix.length);
    const spaceIndex = withoutPrefix.indexOf(" ");

    let name: string;
    let args: string;

    if (spaceIndex === -1) {
      name = withoutPrefix.toLowerCase();
      args = "";
    } else {
      name = withoutPrefix.slice(0, spaceIndex).toLowerCase();
      args = withoutPrefix.slice(spaceIndex + 1).trim();
    }

    const argsArray = args ? args.split(/\s+/).filter(Boolean) : [];

    return {
      name,
      args,
      argsArray,
      options: {},
    };
  }
}

// ============================================================================
// Discord Command Adapter
// ============================================================================

/**
 * Adapter for Discord slash commands
 */
export class DiscordCommandAdapter {
  /**
   * Map unified option type to Discord option type
   */
  private static optionTypeMap: Record<string, DiscordCommandOption["type"]> = {
    string: "String",
    number: "Number",
    boolean: "Boolean",
    user: "User",
    channel: "Channel",
    role: "Role",
    mentionable: "Mentionable",
    attachment: "Attachment",
  };

  /**
   * Convert unified commands to Discord slash command format
   */
  static toDiscordCommands(commands: UnifiedCommand[]): DiscordSlashCommand[] {
    return commands
      .filter(cmd => !cmd.hidden)
      .filter(cmd => !cmd.platforms || cmd.platforms.includes("discord"))
      .map(cmd => ({
        name: cmd.name,
        description: cmd.description,
        type: "ChatInput" as const,
        options: cmd.options?.map(opt => this.convertOption(opt)),
        dm_permission: true,
        nsfw: cmd.nsfw,
      }));
  }

  /**
   * Convert unified option to Discord format
   */
  private static convertOption(option: UnifiedCommandOption): DiscordCommandOption {
    const discordOption: DiscordCommandOption = {
      name: option.name,
      description: option.description,
      type: this.optionTypeMap[option.type] || "String",
      required: option.required,
      autocomplete: option.autocomplete,
    };

    if (option.choices) {
      discordOption.choices = option.choices.map(c => ({
        name: c.name,
        value: c.value,
      }));
    }

    if (option.minValue !== undefined) {
      discordOption.min_value = option.minValue;
    }
    if (option.maxValue !== undefined) {
      discordOption.max_value = option.maxValue;
    }
    if (option.minLength !== undefined) {
      discordOption.min_length = option.minLength;
    }
    if (option.maxLength !== undefined) {
      discordOption.max_length = option.maxLength;
    }

    return discordOption;
  }

  /**
   * Extract options from Discord interaction
   */
  static extractOptions(interaction: {
    options?: {
      data?: Array<{
        name: string;
        value?: string | number | boolean;
      }>;
      getSubcommand?: (required?: boolean) => string | null;
    };
  }): Record<string, unknown> {
    const options: Record<string, unknown> = {};

    if (interaction.options?.data) {
      for (const opt of interaction.options.data) {
        if (opt.value !== undefined) {
          options[opt.name] = opt.value;
        }
      }

      // Try to get subcommand if present
      if (interaction.options.getSubcommand) {
        try {
          const subcommand = interaction.options.getSubcommand(false);
          if (subcommand) {
            options._subcommand = subcommand;
          }
        } catch {
          // No subcommand
        }
      }
    }

    return options;
  }

  /**
   * Parse Discord interaction into command data
   */
  static parseInteraction(
    interaction: {
      commandName?: string;
      options?: {
        data?: Array<{
          name: string;
          value?: string | number | boolean;
        }>;
        getSubcommand?: (required?: boolean) => string | null;
      };
    }
  ): ParsedCommandData | null {
    if (!interaction.commandName) {
      return null;
    }

    const options = this.extractOptions(interaction);

    // Build args string from options
    const argsParts: string[] = [];
    if (interaction.options?.data) {
      for (const opt of interaction.options.data) {
        if (opt.value !== undefined) {
          argsParts.push(String(opt.value));
        }
      }
    }

    return {
      name: interaction.commandName,
      args: argsParts.join(" "),
      argsArray: argsParts,
      options,
    };
  }
}

// ============================================================================
// Universal Command Router
// ============================================================================

/**
 * Universal command router that works across platforms
 */
export class UniversalCommandRouter {
  private prefix: string;

  constructor(options?: CommandRegistryOptions) {
    this.prefix = options?.prefix ?? "/";
  }

  /**
   * Parse command from any platform
   */
  parseCommand(
    ctx: { platform: string; text?: string },
    interaction?: unknown
  ): ParsedCommandData | null {
    // Discord: Use interaction-based parsing
    if (ctx.platform === "discord" && interaction) {
      return DiscordCommandAdapter.parseInteraction(interaction as Parameters<
        typeof DiscordCommandAdapter.parseInteraction
      >[0]);
    }

    // Telegram and other platforms: Use text-based parsing
    if (ctx.text) {
      return TelegramCommandAdapter.parseCommandText(ctx.text, this.prefix);
    }

    return null;
  }
}

// ============================================================================
// Factory Functions
// ============================================================================

/**
 * Create a Telegram command adapter
 */
export function createTelegramAdapter(): typeof TelegramCommandAdapter {
  return TelegramCommandAdapter;
}

/**
 * Create a Discord command adapter
 */
export function createDiscordAdapter(): typeof DiscordCommandAdapter {
  return DiscordCommandAdapter;
}

/**
 * Create a universal command router
 */
export function createCommandRouter(options?: CommandRegistryOptions): UniversalCommandRouter {
  return new UniversalCommandRouter(options);
}
