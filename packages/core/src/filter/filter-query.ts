/**
 * Filter Query Implementation
 *
 * Provides a fluent API for building type-safe event filters.
 */

import type { BaseContext, OmnichatContext } from "../context/types.js";
import type {
  FilterPredicate,
  FilterQuery,
  EventHandler,
  EventType,
} from "./types.js";

/**
 * FilterQuery implementation
 */
class FilterQueryBuilder<T extends BaseContext = OmnichatContext>
  implements FilterQuery<T>
{
  private predicates: FilterPredicate<T>[] = [];
  private eventType?: EventType;
  private handler?: EventHandler<T>;
  private isNegated = false;
  private combineMode: "and" | "or" = "and";

  constructor(eventType?: EventType) {
    this.eventType = eventType;
  }

  /**
   * Add a predicate to the filter
   */
  private addPredicate(predicate: FilterPredicate<T>): this {
    this.predicates.push(predicate);
    return this;
  }

  /**
   * Filter by platform
   */
  platform(platform: string | string[]): FilterQuery<T> {
    const platforms = Array.isArray(platform) ? platform : [platform];
    return this.addPredicate((ctx) => platforms.includes(ctx.platform));
  }

  /**
   * Filter by chat type
   */
  chatType(type: string | string[]): FilterQuery<T> {
    const types = Array.isArray(type) ? type : [type];
    return this.addPredicate((ctx) => {
      if (!ctx.chat) return false;
      return types.includes(ctx.chat.type);
    });
  }

  /**
   * Filter by user ID
   */
  user(userId: string | string[]): FilterQuery<T> {
    const userIds = Array.isArray(userId) ? userId : [userId];
    return this.addPredicate((ctx) => userIds.includes(ctx.from.id));
  }

  /**
   * Filter by chat ID
   */
  chat(chatId: string | string[]): FilterQuery<T> {
    const chatIds = Array.isArray(chatId) ? chatId : [chatId];
    return this.addPredicate((ctx) => chatIds.includes(ctx.chatId));
  }

  /**
   * Filter by text content (regex or string)
   */
  text(pattern: string | RegExp): FilterQuery<T> {
    return this.addPredicate((ctx) => {
      if (!ctx.text) return false;
      if (typeof pattern === "string") {
        return ctx.text.includes(pattern);
      }
      return pattern.test(ctx.text);
    });
  }

  /**
   * Filter by text matching exactly
   */
  textExact(text: string): FilterQuery<T> {
    return this.addPredicate((ctx) => ctx.text === text);
  }

  /**
   * Filter by text starting with
   */
  textStartsWith(prefix: string): FilterQuery<T> {
    return this.addPredicate((ctx) => {
      if (!ctx.text) return false;
      return ctx.text.startsWith(prefix);
    });
  }

  /**
   * Filter by text ending with
   */
  textEndsWith(suffix: string): FilterQuery<T> {
    return this.addPredicate((ctx) => {
      if (!ctx.text) return false;
      return ctx.text.endsWith(suffix);
    });
  }

  /**
   * Filter by text containing
   */
  textContains(substring: string): FilterQuery<T> {
    return this.addPredicate((ctx) => {
      if (!ctx.text) return false;
      return ctx.text.includes(substring);
    });
  }

  /**
   * Filter by command (starts with /)
   */
  command(command: string): FilterQuery<T> {
    const normalizedCommand = command.startsWith("/") ? command : `/${command}`;
    return this.addPredicate((ctx) => {
      if (!ctx.text) return false;
      // Match /command or /command@bot or /command args
      const regex = new RegExp(`^${normalizedCommand}(\\s|$|@)`);
      return regex.test(ctx.text);
    });
  }

  /**
   * Filter by command with any prefix
   */
  commandAny(prefixes: string[] = ["/"]): FilterQuery<T> {
    return this.addPredicate((ctx) => {
      if (!ctx.text) return false;
      return prefixes.some((p) => ctx.text!.startsWith(p));
    });
  }

  /**
   * Filter by regex pattern
   */
  regex(pattern: RegExp): FilterQuery<T> {
    return this.addPredicate((ctx) => {
      if (!ctx.text) return false;
      return pattern.test(ctx.text);
    });
  }

  /**
   * Filter by media type
   */
  mediaType(type: string | string[]): FilterQuery<T> {
    const types = Array.isArray(type) ? type : [type];
    return this.addPredicate((ctx) => {
      if (!ctx.media) return false;
      return types.includes(ctx.media.type);
    });
  }

  /**
   * Filter by custom predicate
   */
  where(predicate: FilterPredicate<T>): FilterQuery<T> {
    return this.addPredicate(predicate);
  }

  /**
   * Combine with AND logic
   */
  and(...filters: FilterQuery<T>[]): FilterQuery<T> {
    const predicates = filters.map((f) => f.build());
    return this.addPredicate(async (ctx) => {
      for (const pred of predicates) {
        if (!(await pred(ctx))) return false;
      }
      return true;
    });
  }

  /**
   * Combine with OR logic
   */
  or(...filters: FilterQuery<T>[]): FilterQuery<T> {
    const predicates = filters.map((f) => f.build());
    return this.addPredicate(async (ctx) => {
      for (const pred of predicates) {
        if (await pred(ctx)) return true;
      }
      return false;
    });
  }

  /**
   * Invert the filter
   */
  not(): FilterQuery<T> {
    this.isNegated = !this.isNegated;
    return this;
  }

  /**
   * Build the final filter predicate
   */
  build(): FilterPredicate<T> {
    const predicates = [...this.predicates];
    const negated = this.isNegated;
    const mode = this.combineMode;

    return async (ctx: T): Promise<boolean> => {
      if (predicates.length === 0) return true;

      if (mode === "or") {
        for (const pred of predicates) {
          if (await pred(ctx)) {
            return negated ? false : true;
          }
        }
        return negated ? true : false;
      }

      // AND mode (default)
      for (const pred of predicates) {
        if (!(await pred(ctx))) {
          return negated ? true : false;
        }
      }
      return negated ? false : true;
    };
  }

  /**
   * Register handler for this filter
   */
  do(handler: EventHandler<T>): void {
    this.handler = handler;
  }

  /**
   * Get the registered handler
   */
  getHandler(): EventHandler<T> | undefined {
    return this.handler;
  }

  /**
   * Get the event type
   */
  getEventType(): EventType | undefined {
    return this.eventType;
  }
}

/**
 * Create a new filter query
 */
export function filter<T extends BaseContext = OmnichatContext>(
  eventType?: EventType
): FilterQuery<T> {
  return new FilterQueryBuilder<T>(eventType);
}

/**
 * Create a filter query for text messages
 */
export function textFilter<T extends BaseContext = OmnichatContext>(): FilterQuery<T> {
  return filter<T>("message:text").where((ctx) => ctx.text !== undefined);
}

/**
 * Create a filter query for media messages
 */
export function mediaFilter<T extends BaseContext = OmnichatContext>(): FilterQuery<T> {
  return filter<T>("message:media").where((ctx) => ctx.media !== undefined);
}

/**
 * Create a filter query for commands
 */
export function commandFilter<T extends BaseContext = OmnichatContext>(
  command: string
): FilterQuery<T> {
  return filter<T>("command").command(command);
}

/**
 * Create a filter query for specific platforms
 */
export function platformFilter<T extends BaseContext = OmnichatContext>(
  platform: string | string[]
): FilterQuery<T> {
  return filter<T>().platform(platform);
}

/**
 * Create a filter query for private chats
 */
export function privateChatFilter<T extends BaseContext = OmnichatContext>(): FilterQuery<T> {
  return filter<T>().chatType("private");
}

/**
 * Create a filter query for group chats
 */
export function groupChatFilter<T extends BaseContext = OmnichatContext>(): FilterQuery<T> {
  return filter<T>().chatType(["group", "supergroup"]);
}

/**
 * Pre-built filter predicates
 */
export const filters = {
  /** Match any text message */
  hasText: <T extends BaseContext>(ctx: T): boolean => ctx.text !== undefined,

  /** Match any media message */
  hasMedia: <T extends BaseContext>(ctx: T): boolean => ctx.media !== undefined,

  /** Match private chat */
  isPrivate: <T extends BaseContext>(ctx: T): boolean =>
    ctx.chat?.type === "private",

  /** Match group chat */
  isGroup: <T extends BaseContext>(ctx: T): boolean =>
    ctx.chat?.type === "group" || ctx.chat?.type === "supergroup",

  /** Match reply message */
  isReply: <T extends BaseContext>(ctx: T): boolean => ctx.isReply === true,

  /** Match forwarded message */
  isForward: <T extends BaseContext>(ctx: T): boolean => ctx.isForwarded === true,

  /** Match from specific user */
  fromUser: <T extends BaseContext>(userId: string) =>
    (ctx: T): boolean => ctx.from.id === userId,

  /** Match from specific chat */
  fromChat: <T extends BaseContext>(chatId: string) =>
    (ctx: T): boolean => ctx.chatId === chatId,

  /** Match text starting with */
  startsWith: <T extends BaseContext>(prefix: string) =>
    (ctx: T): boolean => ctx.text?.startsWith(prefix) ?? false,

  /** Match text ending with */
  endsWith: <T extends BaseContext>(suffix: string) =>
    (ctx: T): boolean => ctx.text?.endsWith(suffix) ?? false,

  /** Match text containing */
  contains: <T extends BaseContext>(substring: string) =>
    (ctx: T): boolean => ctx.text?.includes(substring) ?? false,

  /** Match regex pattern */
  matches: <T extends BaseContext>(pattern: RegExp) =>
    (ctx: T): boolean => pattern.test(ctx.text ?? ""),

  /** Match media type */
  mediaType: <T extends BaseContext>(type: string | string[]) => {
    const types = Array.isArray(type) ? type : [type];
    return (ctx: T): boolean => {
      if (!ctx.media) return false;
      return types.includes(ctx.media.type);
    };
  },
};
