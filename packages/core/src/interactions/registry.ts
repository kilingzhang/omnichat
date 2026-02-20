/**
 * Interaction Registry
 * Unified management for button, select menu, and modal interactions
 */

import type {
  InteractionHandler,
  InteractionFilter,
  InteractionRegistrationOptions,
  AnyInteractionContext,
  ButtonInteractionContext,
  SelectInteractionContext,
  ModalInteractionContext,
  UnifiedButton,
  ButtonRow,
  UnifiedSelectMenu,
  InteractionReplyContent,
} from "./types.js";
import { INTERACTION_CAPABILITIES } from "./types.js";

// ============================================================================
// Types
// ============================================================================

interface RegisteredHandler {
  id: string;
  customId: string | RegExp;
  handler: InteractionHandler;
  filter?: InteractionFilter;
  platforms?: string[];
  once: boolean;
  timeout?: number;
  timeoutId?: ReturnType<typeof setTimeout>;
}

interface PendingInteraction {
  resolve: (ctx: AnyInteractionContext) => void;
  reject: (error: Error) => void;
  timeoutId: ReturnType<typeof setTimeout>;
}

// ============================================================================
// Interaction Registry
// ============================================================================

/**
 * Unified Interaction Registry
 * Manages handlers for buttons, select menus, and modals across all platforms
 */
export class InteractionRegistry {
  private handlers: Map<string, RegisteredHandler> = new Map();
  private pendingInteractions: Map<string, PendingInteraction> = new Map();
  private handlerIdCounter = 0;
  private defaultTimeout: number;

  constructor(options?: { defaultTimeout?: number }) {
    this.defaultTimeout = options?.defaultTimeout ?? 30000; // 30 seconds default
  }

  // ============================================================================
  // Handler Registration
  // ============================================================================

  /**
   * Register a button click handler
   */
  onButton(
    customId: string | RegExp,
    handler: InteractionHandler<ButtonInteractionContext>,
    options?: InteractionRegistrationOptions
  ): string {
    return this.register(customId, handler as InteractionHandler, options);
  }

  /**
   * Register a select menu handler
   */
  onSelect(
    customId: string | RegExp,
    handler: InteractionHandler<SelectInteractionContext>,
    options?: InteractionRegistrationOptions
  ): string {
    return this.register(customId, handler as InteractionHandler, options);
  }

  /**
   * Register a modal submit handler
   */
  onModal(
    customId: string | RegExp,
    handler: InteractionHandler<ModalInteractionContext>,
    options?: InteractionRegistrationOptions
  ): string {
    return this.register(customId, handler as InteractionHandler, options);
  }

  /**
   * Register a generic interaction handler
   */
  register(
    customId: string | RegExp,
    handler: InteractionHandler,
    options?: InteractionRegistrationOptions
  ): string {
    const id = `handler_${++this.handlerIdCounter}`;

    const registered: RegisteredHandler = {
      id,
      customId: options?.customId ?? customId,
      handler: handler as InteractionHandler,
      filter: undefined,
      platforms: options?.platforms,
      once: options?.once ?? false,
      timeout: options?.timeout,
    };

    this.handlers.set(id, registered);
    return id;
  }

  /**
   * Unregister a handler
   */
  unregister(handlerId: string): boolean {
    const handler = this.handlers.get(handlerId);
    if (!handler) return false;

    if (handler.timeoutId) {
      clearTimeout(handler.timeoutId);
    }
    this.handlers.delete(handlerId);
    return true;
  }

  /**
   * Remove all handlers
   */
  clear(): void {
    for (const handler of this.handlers.values()) {
      if (handler.timeoutId) {
        clearTimeout(handler.timeoutId);
      }
    }
    this.handlers.clear();

    for (const pending of this.pendingInteractions.values()) {
      clearTimeout(pending.timeoutId);
      pending.reject(new Error("Interaction registry cleared"));
    }
    this.pendingInteractions.clear();
  }

  // ============================================================================
  // Interaction Processing
  // ============================================================================

  /**
   * Process an incoming interaction
   */
  async process(ctx: AnyInteractionContext): Promise<boolean> {
    // Check for pending waitFor promises first
    const pending = this.pendingInteractions.get(ctx.customId);
    if (pending) {
      clearTimeout(pending.timeoutId);
      this.pendingInteractions.delete(ctx.customId);
      pending.resolve(ctx);
      return true;
    }

    // Find matching handlers
    const matches: RegisteredHandler[] = [];

    for (const handler of this.handlers.values()) {
      // Check platform filter
      if (handler.platforms && !handler.platforms.includes(ctx.platform)) {
        continue;
      }

      // Check custom ID match
      if (!this.matchesCustomId(ctx.customId, handler.customId)) {
        continue;
      }

      matches.push(handler);
    }

    if (matches.length === 0) {
      return false;
    }

    // Execute handlers
    for (const match of matches) {
      try {
        await match.handler(ctx);

        // Remove one-time handlers
        if (match.once) {
          this.unregister(match.id);
        }
      } catch (error) {
        console.error(`Error in interaction handler ${match.id}:`, error);
      }
    }

    return true;
  }

  /**
   * Check if a custom ID matches a pattern
   */
  private matchesCustomId(customId: string, pattern: string | RegExp): boolean {
    if (pattern instanceof RegExp) {
      return pattern.test(customId);
    }

    // Support wildcard matching (e.g., "poll_*" matches "poll_123")
    if (pattern.includes("*")) {
      const regex = new RegExp(
        "^" + pattern.replace(/\*/g, ".*") + "$"
      );
      return regex.test(customId);
    }

    return customId === pattern;
  }

  // ============================================================================
  // Wait For Interaction
  // ============================================================================

  /**
   * Wait for a specific interaction
   * Returns a promise that resolves when the interaction is received
   */
  waitFor(
    customId: string,
    options?: { timeout?: number }
  ): Promise<AnyInteractionContext> {
    return new Promise((resolve, reject) => {
      const timeout = options?.timeout ?? this.defaultTimeout;

      const timeoutId = setTimeout(() => {
        this.pendingInteractions.delete(customId);
        reject(new Error(`Interaction timeout: ${customId}`));
      }, timeout);

      this.pendingInteractions.set(customId, {
        resolve: resolve as (ctx: AnyInteractionContext) => void,
        reject,
        timeoutId,
      });
    });
  }

  /**
   * Wait for a button click
   */
  waitForButton(
    customId: string,
    options?: { timeout?: number }
  ): Promise<ButtonInteractionContext> {
    return this.waitFor(customId, options) as Promise<ButtonInteractionContext>;
  }

  /**
   * Wait for a select menu selection
   */
  waitForSelect(
    customId: string,
    options?: { timeout?: number }
  ): Promise<SelectInteractionContext> {
    return this.waitFor(customId, options) as Promise<SelectInteractionContext>;
  }

  /**
   * Wait for a modal submission
   */
  waitForModal(
    customId: string,
    options?: { timeout?: number }
  ): Promise<ModalInteractionContext> {
    return this.waitFor(customId, options) as Promise<ModalInteractionContext>;
  }

  // ============================================================================
  // Utilities
  // ============================================================================

  /**
   * Get the number of registered handlers
   */
  get size(): number {
    return this.handlers.size;
  }

  /**
   * Get the number of pending wait requests
   */
  get pending(): number {
    return this.pendingInteractions.size;
  }

  /**
   * Check if platform supports a feature
   */
  static getCapabilities(platform: string) {
    return INTERACTION_CAPABILITIES[platform as keyof typeof INTERACTION_CAPABILITIES];
  }
}

// ============================================================================
// Response Builder
// ============================================================================

/**
 * Unified Response Builder
 * Build cross-platform interaction responses
 */
export class ResponseBuilder {
  private content: InteractionReplyContent = {};

  text(text: string): this {
    this.content.text = text;
    return this;
  }

  buttons(buttons: UnifiedButton[] | ButtonRow[]): this {
    this.content.buttons = buttons;
    return this;
  }

  addButton(button: UnifiedButton): this {
    if (!this.content.buttons) {
      this.content.buttons = [];
    }
    if (Array.isArray(this.content.buttons) && !('buttons' in this.content.buttons)) {
      (this.content.buttons as UnifiedButton[]).push(button);
    }
    return this;
  }

  selectMenu(menu: UnifiedSelectMenu): this {
    this.content.selectMenu = menu;
    return this;
  }

  ephemeral(ephemeral = true): this {
    this.content.ephemeral = ephemeral;
    return this;
  }

  embed(embed: InteractionReplyContent['embed']): this {
    this.content.embed = embed;
    return this;
  }

  build(): InteractionReplyContent {
    return { ...this.content };
  }
}

// ============================================================================
// Button Builder
// ============================================================================

/**
 * Unified Button Builder
 */
export class ButtonBuilder {
  private button: UnifiedButton;

  constructor(id?: string, label?: string) {
    this.button = { id: id ?? "", label: label ?? "" };
  }

  id(id: string): this {
    this.button.id = id;
    return this;
  }

  label(label: string): this {
    this.button.label = label;
    return this;
  }

  style(style: UnifiedButton['style']): this {
    this.button.style = style;
    return this;
  }

  url(url: string): this {
    this.button.url = url;
    this.button.style = "link";
    return this;
  }

  emoji(emoji: string): this {
    this.button.emoji = emoji;
    return this;
  }

  disabled(disabled = true): this {
    this.button.disabled = disabled;
    return this;
  }

  primary(): this {
    return this.style("primary");
  }

  secondary(): this {
    return this.style("secondary");
  }

  success(): this {
    return this.style("success");
  }

  danger(): this {
    return this.style("danger");
  }

  build(): UnifiedButton {
    if (!this.button.id) {
      throw new Error("Button ID is required");
    }
    if (!this.button.label && !this.button.emoji) {
      throw new Error("Button label or emoji is required");
    }
    return { ...this.button };
  }
}

// ============================================================================
// Select Menu Builder
// ============================================================================

/**
 * Unified Select Menu Builder
 */
export class SelectMenuBuilder {
  private menu: UnifiedSelectMenu;

  constructor(id?: string) {
    this.menu = { id: id ?? "", type: "string", options: [] };
  }

  id(id: string): this {
    this.menu.id = id;
    return this;
  }

  type(type: UnifiedSelectMenu['type']): this {
    this.menu.type = type;
    return this;
  }

  placeholder(placeholder: string): this {
    this.menu.placeholder = placeholder;
    return this;
  }

  minValues(min: number): this {
    this.menu.minValues = min;
    return this;
  }

  maxValues(max: number): this {
    this.menu.maxValues = max;
    return this;
  }

  disabled(disabled = true): this {
    this.menu.disabled = disabled;
    return this;
  }

  addOption(option: UnifiedSelectMenu['options'] extends (infer T)[] | undefined ? T : never): this {
    if (!this.menu.options) {
      this.menu.options = [];
    }
    this.menu.options.push(option);
    return this;
  }

  options(options: UnifiedSelectMenu['options']): this {
    this.menu.options = options;
    return this;
  }

  build(): UnifiedSelectMenu {
    if (!this.menu.id) {
      throw new Error("Select menu ID is required");
    }
    if (this.menu.type === "string" && (!this.menu.options || this.menu.options.length === 0)) {
      throw new Error("String select menu requires at least one option");
    }
    return { ...this.menu };
  }
}

// ============================================================================
// Factory Functions
// ============================================================================

/**
 * Create a new interaction registry
 */
export function createInteractionRegistry(options?: { defaultTimeout?: number }): InteractionRegistry {
  return new InteractionRegistry(options);
}

/**
 * Create a response builder
 */
export function response(): ResponseBuilder {
  return new ResponseBuilder();
}

/**
 * Create a button builder
 */
export function button(id?: string, label?: string): ButtonBuilder {
  return new ButtonBuilder(id, label);
}

/**
 * Create a select menu builder
 */
export function selectMenu(id?: string): SelectMenuBuilder {
  return new SelectMenuBuilder(id);
}
