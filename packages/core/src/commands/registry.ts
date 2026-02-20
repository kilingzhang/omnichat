/**
 * Command Registry
 * Unified command management for cross-platform bots
 */

import type {
  UnifiedCommand,
  UnifiedCommandOption,
  CommandContext,
  CommandHandler,
  CommandRegistryOptions,
  CommandRegistrationResult,
  CommandValidationError,
} from "./types.js";
import { CommandValidationError as ValidationError } from "./types.js";

/**
 * Command Registry
 * Manages command registration, routing, and help generation
 */
export class CommandRegistry {
  private commands: Map<string, UnifiedCommand> = new Map();
  private aliases: Map<string, string> = new Map();
  private cooldowns: Map<string, Map<string, number>> = new Map();
  private options: Required<CommandRegistryOptions>;

  constructor(options: CommandRegistryOptions = {}) {
    this.options = {
      prefix: options.prefix ?? '/',
      autoRegister: options.autoRegister ?? false,
      defaultCooldown: options.defaultCooldown ?? 0,
      enableHelp: options.enableHelp ?? true,
      helpCommandName: options.helpCommandName ?? 'help',
    };
  }

  /**
   * Validate a command definition
   */
  private validate(command: UnifiedCommand): void {
    // Name validation
    if (!command.name || command.name.length === 0) {
      throw new ValidationError('', 'name', 'Command name is required');
    }
    
    if (!/^[a-z][a-z0-9_]*$/.test(command.name)) {
      throw new ValidationError(
        command.name,
        'name',
        'Command name must be lowercase, start with a letter, and contain only letters, numbers, and underscores'
      );
    }

    if (command.name.length > 32) {
      throw new ValidationError(command.name, 'name', 'Command name must be 32 characters or less');
    }

    // Description validation
    if (!command.description || command.description.length === 0) {
      throw new ValidationError(command.name, 'description', 'Command description is required');
    }

    if (command.description.length > 100) {
      throw new ValidationError(command.name, 'description', 'Description must be 100 characters or less');
    }

    // Options validation
    if (command.options) {
      const optionNames = new Set<string>();
      for (const option of command.options) {
        if (optionNames.has(option.name)) {
          throw new ValidationError(command.name, 'options', `Duplicate option name: ${option.name}`);
        }
        optionNames.add(option.name);
        
        this.validateOption(command.name, option);
      }
    }

    // Handler validation
    if (typeof command.handler !== 'function') {
      throw new ValidationError(command.name, 'handler', 'Command handler must be a function');
    }
  }

  /**
   * Validate a command option
   */
  private validateOption(commandName: string, option: UnifiedCommandOption): void {
    if (!option.name || !/^[a-z][a-z0-9_]*$/.test(option.name)) {
      throw new ValidationError(
        commandName,
        'options',
        `Invalid option name: ${option.name}`
      );
    }

    if (!option.description || option.description.length > 100) {
      throw new ValidationError(
        commandName,
        'options',
        `Option ${option.name} must have a description of 100 characters or less`
      );
    }
  }

  /**
   * Register a command
   */
  async register(command: UnifiedCommand): Promise<CommandRegistrationResult> {
    try {
      this.validate(command);
      
      // Check for existing command
      if (this.commands.has(command.name)) {
        return {
          success: false,
          name: command.name,
          error: `Command '${command.name}' is already registered`,
        };
      }

      // Register command
      this.commands.set(command.name, command);
      
      // Register aliases
      if (command.aliases) {
        for (const alias of command.aliases) {
          if (this.aliases.has(alias)) {
            console.warn(`Alias '${alias}' is already in use, skipping`);
            continue;
          }
          this.aliases.set(alias, command.name);
        }
      }

      // Initialize cooldown map for this command
      if (command.cooldown || this.options.defaultCooldown) {
        this.cooldowns.set(command.name, new Map());
      }

      return { success: true, name: command.name };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      return { success: false, name: command.name, error: message };
    }
  }

  /**
   * Register multiple commands
   */
  async registerAll(commands: UnifiedCommand[]): Promise<CommandRegistrationResult[]> {
    const results: CommandRegistrationResult[] = [];
    for (const command of commands) {
      results.push(await this.register(command));
    }
    return results;
  }

  /**
   * Unregister a command
   */
  unregister(name: string): boolean {
    const command = this.commands.get(name);
    if (!command) return false;

    // Remove command
    this.commands.delete(name);
    
    // Remove aliases
    if (command.aliases) {
      for (const alias of command.aliases) {
        this.aliases.delete(alias);
      }
    }

    // Remove cooldowns
    this.cooldowns.delete(name);

    return true;
  }

  /**
   * Get a command by name or alias
   */
  get(name: string): UnifiedCommand | undefined {
    // Check direct name
    const command = this.commands.get(name);
    if (command) return command;

    // Check aliases
    const aliasedName = this.aliases.get(name);
    if (aliasedName) {
      return this.commands.get(aliasedName);
    }

    return undefined;
  }

  /**
   * Get all registered commands
   */
  getAll(): UnifiedCommand[] {
    return Array.from(this.commands.values());
  }

  /**
   * Get commands by category
   */
  getByCategory(category: string): UnifiedCommand[] {
    return this.getAll().filter(cmd => cmd.category === category);
  }

  /**
   * Get visible commands (not hidden)
   */
  getVisible(): UnifiedCommand[] {
    return this.getAll().filter(cmd => !cmd.hidden);
  }

  /**
   * Check if a command is on cooldown for a user
   */
  isOnCooldown(commandName: string, userId: string): boolean {
    const cooldownMap = this.cooldowns.get(commandName);
    if (!cooldownMap) return false;

    const lastUsed = cooldownMap.get(userId);
    if (!lastUsed) return false;

    const command = this.commands.get(commandName);
    const cooldownMs = command?.cooldown ?? this.options.defaultCooldown;
    
    return Date.now() - lastUsed < cooldownMs;
  }

  /**
   * Get remaining cooldown time in milliseconds
   */
  getRemainingCooldown(commandName: string, userId: string): number {
    const cooldownMap = this.cooldowns.get(commandName);
    if (!cooldownMap) return 0;

    const lastUsed = cooldownMap.get(userId);
    if (!lastUsed) return 0;

    const command = this.commands.get(commandName);
    const cooldownMs = command?.cooldown ?? this.options.defaultCooldown;
    
    return Math.max(0, cooldownMs - (Date.now() - lastUsed));
  }

  /**
   * Set cooldown for a user
   */
  setCooldown(commandName: string, userId: string): void {
    let cooldownMap = this.cooldowns.get(commandName);
    if (!cooldownMap) {
      cooldownMap = new Map();
      this.cooldowns.set(commandName, cooldownMap);
    }
    cooldownMap.set(userId, Date.now());
  }

  /**
   * Generate help text for all commands
   */
  generateHelpText(category?: string): string {
    const commands = category 
      ? this.getByCategory(category)
      : this.getVisible();

    if (commands.length === 0) {
      return 'No commands available.';
    }

    const lines: string[] = ['Available Commands:', ''];
    
    // Group by category
    const categorized = new Map<string, UnifiedCommand[]>();
    for (const cmd of commands) {
      const cat = cmd.category ?? 'General';
      if (!categorized.has(cat)) {
        categorized.set(cat, []);
      }
      categorized.get(cat)!.push(cmd);
    }

    // Generate text
    for (const [cat, cmds] of categorized) {
      lines.push(`[${cat}]`);
      for (const cmd of cmds) {
        const prefix = this.options.prefix;
        lines.push(`  ${prefix}${cmd.name} - ${cmd.description}`);
        if (cmd.usage && cmd.usage.length > 0) {
          for (const usage of cmd.usage) {
            lines.push(`    Example: ${prefix}${cmd.name} ${usage.example}`);
          }
        }
      }
      lines.push('');
    }

    return lines.join('\n');
  }

  /**
   * Get the command prefix
   */
  get prefix(): string {
    return this.options.prefix;
  }

  /**
   * Get number of registered commands
   */
  get size(): number {
    return this.commands.size;
  }
}
