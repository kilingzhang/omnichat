/**
 * Event Emitter Implementation
 *
 * Provides type-safe event handling with filtering support.
 */

import type { BaseContext, OmnichatContext } from "../context/types.js";
import type {
  EventType,
  EventHandler,
  FilterPredicate,
  EventEmitter,
  FilterQuery,
  EventListenerEntry,
} from "./types.js";
import { filter } from "./filter-query.js";
import { matchEventType } from "./types.js";

/**
 * Event Emitter implementation
 */
export class OmnichatEventEmitter<T extends BaseContext = OmnichatContext>
  implements EventEmitter<T>
{
  private listeners: Map<EventType, EventListenerEntry<T>[]> = new Map();
  private wildcardListeners: EventListenerEntry<T>[] = [];

  /**
   * Register event handler
   */
  on<E extends EventType>(
    event: E,
    handler: EventHandler<T>,
    options?: { filter?: FilterPredicate<T>; priority?: number }
  ): void {
    this.addListener(event, handler, { ...options, once: false });
  }

  /**
   * Register one-time event handler
   */
  once<E extends EventType>(
    event: E,
    handler: EventHandler<T>,
    options?: { filter?: FilterPredicate<T>; priority?: number }
  ): void {
    this.addListener(event, handler, { ...options, once: true });
  }

  /**
   * Remove event handler
   */
  off<E extends EventType>(event: E, handler: EventHandler<T>): void {
    const listeners = this.listeners.get(event);
    if (!listeners) return;

    const index = listeners.findIndex((l) => l.handler === handler);
    if (index !== -1) {
      listeners.splice(index, 1);
    }
  }

  /**
   * Emit event to all matching handlers
   */
  async emit(event: EventType, ctx: T): Promise<void> {
    const listeners = this.listeners.get(event) || [];
    const allListeners = [...listeners, ...this.wildcardListeners];

    // Sort by priority (lower = higher priority)
    allListeners.sort((a, b) => (a.priority || 0) - (b.priority || 0));

    const toRemove: EventListenerEntry<T>[] = [];

    for (const entry of allListeners) {
      // Check filter predicate
      if (entry.filter) {
        const matches = await entry.filter(ctx);
        if (!matches) continue;
      }

      // Check event type match (for wildcards)
      if (entry.event !== event && entry.event !== "*") {
        if (!matchEventType(event, entry.event)) {
          continue;
        }
      }

      // Execute handler
      try {
        await entry.handler(ctx);
      } catch (error) {
        console.error(`Error in event handler for ${event}:`, error);
      }

      // Mark for removal if once
      if (entry.once) {
        toRemove.push(entry);
      }
    }

    // Remove one-time handlers
    for (const entry of toRemove) {
      const list = this.listeners.get(entry.event);
      if (list) {
        const index = list.indexOf(entry);
        if (index !== -1) {
          list.splice(index, 1);
        }
      }
    }
  }

  /**
   * Create filter query
   */
  filter(event?: EventType): FilterQuery<T> {
    const query = filter<T>(event);

    // Override the do method to register the handler
    query.do = (handler: EventHandler<T>) => {
      const eventType = query.getEventType?.() || "message";
      this.on(eventType, handler, {
        filter: query.build(),
      });
    };

    return query;
  }

  /**
   * Add listener to internal map
   */
  private addListener(
    event: EventType,
    handler: EventHandler<T>,
    options: {
      filter?: FilterPredicate<T>;
      priority?: number;
      once?: boolean;
    }
  ): void {
    const entry: EventListenerEntry<T> = {
      event,
      handler,
      filter: options.filter,
      once: options.once,
      priority: options.priority,
    };

    // Handle wildcard
    if (event === "*") {
      this.wildcardListeners.push(entry);
      return;
    }

    if (!this.listeners.has(event)) {
      this.listeners.set(event, []);
    }
    this.listeners.get(event)!.push(entry);
  }

  /**
   * Remove all listeners for an event
   */
  removeAllListeners(event?: EventType): void {
    if (event) {
      this.listeners.delete(event);
    } else {
      this.listeners.clear();
      this.wildcardListeners = [];
    }
  }

  /**
   * Get listener count for an event
   */
  listenerCount(event: EventType): number {
    const listeners = this.listeners.get(event) || [];
    return listeners.length;
  }

  /**
   * Get all registered events
   */
  eventNames(): EventType[] {
    return Array.from(this.listeners.keys());
  }
}

/**
 * Create a new event emitter
 */
export function createEventEmitter<
  T extends BaseContext = OmnichatContext
>(): EventEmitter<T> {
  return new OmnichatEventEmitter<T>();
}

// ============================================================================
// Convenience Methods for Common Event Types
// ============================================================================

/**
 * Extended event emitter with convenience methods
 */
export class ExtendedEventEmitter<
  T extends BaseContext = OmnichatContext
> extends OmnichatEventEmitter<T> {
  /**
   * Listen for text messages
   */
  onText(handler: (ctx: T & { text: string }) => void | Promise<void>): void {
    this.on("message:text", handler as EventHandler<T>, {
      filter: (ctx) => ctx.text !== undefined,
    });
  }

  /**
   * Listen for media messages
   */
  onMedia(
    handler: (ctx: T & { media: NonNullable<T["media"]> }) => void | Promise<void>
  ): void {
    this.on("message:media", handler as EventHandler<T>, {
      filter: (ctx) => ctx.media !== undefined,
    });
  }

  /**
   * Listen for commands
   */
  onCommand(
    command: string,
    handler: (ctx: T & { text: string; command: string; args: string }) => void | Promise<void>
  ): void {
    const normalizedCommand = command.startsWith("/") ? command : `/${command}`;
    const regex = new RegExp(`^${normalizedCommand}(?:@\\w+)?\\s*(.*)$`);

    this.on("command", handler as EventHandler<T>, {
      filter: (ctx) => {
        if (!ctx.text) return false;
        return regex.test(ctx.text);
      },
    });
  }

  /**
   * Listen for any command
   */
  onAnyCommand(
    handler: (ctx: T & { text: string; command: string; args: string }) => void | Promise<void>
  ): void {
    this.on("command", handler as EventHandler<T>, {
      filter: (ctx) => {
        if (!ctx.text) return false;
        return ctx.text.startsWith("/");
      },
    });
  }

  /**
   * Listen for private chat messages
   */
  onPrivate(handler: EventHandler<T>): void {
    this.on("message", handler, {
      filter: (ctx) => ctx.chat?.type === "private",
    });
  }

  /**
   * Listen for group chat messages
   */
  onGroup(handler: EventHandler<T>): void {
    this.on("message", handler, {
      filter: (ctx) =>
        ctx.chat?.type === "group" || ctx.chat?.type === "supergroup",
    });
  }

  /**
   * Listen for replies
   */
  onReply(handler: EventHandler<T>): void {
    this.on("message:reply", handler, {
      filter: (ctx) => ctx.isReply === true,
    });
  }

  /**
   * Listen for forwarded messages
   */
  onForward(handler: EventHandler<T>): void {
    this.on("message:forward", handler, {
      filter: (ctx) => ctx.isForwarded === true,
    });
  }

  /**
   * Listen for specific platform events
   */
  onPlatform(platform: string, handler: EventHandler<T>): void {
    this.on("message", handler, {
      filter: (ctx) => ctx.platform === platform,
    });
  }
}

/**
 * Create an extended event emitter with convenience methods
 */
export function createExtendedEventEmitter<
  T extends BaseContext = OmnichatContext
>(): ExtendedEventEmitter<T> {
  return new ExtendedEventEmitter<T>();
}
