import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  createEventEmitter,
  createExtendedEventEmitter,
  filter,
  textFilter,
  mediaFilter,
  commandFilter,
  platformFilter,
  privateChatFilter,
  groupChatFilter,
  filters,
  hasText,
  hasMedia,
  isPrivateChat,
  isGroupChat,
  isReply,
  isForward,
  matchEventType,
  parseEventType,
  isPlatformEvent,
  getEventPlatform,
} from "./index.js";
import type { BaseContext } from "../context/types.js";

// Create mock context
function createMockContext(
  platform: string = "test",
  overrides: Partial<BaseContext> = {}
): BaseContext {
  return {
    platform,
    messageId: "msg-123",
    chatId: "chat-123",
    from: { id: "user-123", name: "Test User" },
    text: "Hello!",
    timestamp: Date.now(),
    reply: vi.fn().mockResolvedValue({ platform, messageId: "reply-123", chatId: "chat-123", timestamp: Date.now() }),
    edit: vi.fn().mockResolvedValue({ platform, messageId: "edit-123", chatId: "chat-123", timestamp: Date.now() }),
    delete: vi.fn().mockResolvedValue(undefined),
    react: vi.fn().mockResolvedValue(undefined),
    typing: vi.fn().mockResolvedValue(undefined),
    sendText: vi.fn().mockResolvedValue({ platform, messageId: "send-123", chatId: "chat-123", timestamp: Date.now() }),
    sendPhoto: vi.fn().mockResolvedValue({ platform, messageId: "photo-123", chatId: "chat-123", timestamp: Date.now() }),
    getAdapter: vi.fn().mockReturnValue({
      platform,
      send: vi.fn().mockResolvedValue({ platform, messageId: "send-123", chatId: "chat-123", timestamp: Date.now() }),
    }),
    ...overrides,
  } as unknown as BaseContext;
}

describe("FilterQuery", () => {
  describe("platform filter", () => {
    it("should filter by single platform", async () => {
      const query = filter().platform("telegram");
      const predicate = query.build();

      expect(await predicate(createMockContext("telegram"))).toBe(true);
      expect(await predicate(createMockContext("discord"))).toBe(false);
    });

    it("should filter by multiple platforms", async () => {
      const query = filter().platform(["telegram", "discord"]);
      const predicate = query.build();

      expect(await predicate(createMockContext("telegram"))).toBe(true);
      expect(await predicate(createMockContext("discord"))).toBe(true);
      expect(await predicate(createMockContext("slack"))).toBe(false);
    });
  });

  describe("chatType filter", () => {
    it("should filter by chat type", async () => {
      const query = filter().chatType("private");
      const predicate = query.build();

      expect(
        await predicate(createMockContext("test", { chat: { id: "chat-123", type: "private" } }))
      ).toBe(true);
      expect(
        await predicate(createMockContext("test", { chat: { id: "chat-123", type: "group" } }))
      ).toBe(false);
    });
  });

  describe("user filter", () => {
    it("should filter by user ID", async () => {
      const query = filter().user("admin-123");
      const predicate = query.build();

      expect(
        await predicate(createMockContext("test", { from: { id: "admin-123", name: "Admin" } }))
      ).toBe(true);
      expect(
        await predicate(createMockContext("test", { from: { id: "user-456", name: "User" } }))
      ).toBe(false);
    });
  });

  describe("chat filter", () => {
    it("should filter by chat ID", async () => {
      const query = filter().chat("chat-123");
      const predicate = query.build();

      expect(await predicate(createMockContext("test", { chatId: "chat-123" }))).toBe(true);
      expect(await predicate(createMockContext("test", { chatId: "chat-456" }))).toBe(false);
    });
  });

  describe("text filters", () => {
    it("should filter by exact text", async () => {
      const query = filter().textExact("Hello!");
      const predicate = query.build();

      expect(await predicate(createMockContext("test", { text: "Hello!" }))).toBe(true);
      expect(await predicate(createMockContext("test", { text: "Hello World" }))).toBe(false);
    });

    it("should filter by text starts with", async () => {
      const query = filter().textStartsWith("/start");
      const predicate = query.build();

      expect(await predicate(createMockContext("test", { text: "/start" }))).toBe(true);
      expect(await predicate(createMockContext("test", { text: "/start now" }))).toBe(true);
      expect(await predicate(createMockContext("test", { text: "start" }))).toBe(false);
    });

    it("should filter by text ends with", async () => {
      const query = filter().textEndsWith("!");
      const predicate = query.build();

      expect(await predicate(createMockContext("test", { text: "Hello!" }))).toBe(true);
      expect(await predicate(createMockContext("test", { text: "Hello" }))).toBe(false);
    });

    it("should filter by text contains", async () => {
      const query = filter().textContains("world");
      const predicate = query.build();

      expect(await predicate(createMockContext("test", { text: "Hello world!" }))).toBe(true);
      expect(await predicate(createMockContext("test", { text: "Hello!" }))).toBe(false);
    });

    it("should filter by regex", async () => {
      const query = filter().regex(/^\/\w+/);
      const predicate = query.build();

      expect(await predicate(createMockContext("test", { text: "/start" }))).toBe(true);
      expect(await predicate(createMockContext("test", { text: "/help" }))).toBe(true);
      expect(await predicate(createMockContext("test", { text: "start" }))).toBe(false);
    });
  });

  describe("command filter", () => {
    it("should filter by command", async () => {
      const query = filter().command("start");
      const predicate = query.build();

      expect(await predicate(createMockContext("test", { text: "/start" }))).toBe(true);
      expect(await predicate(createMockContext("test", { text: "/start now" }))).toBe(true);
      expect(await predicate(createMockContext("test", { text: "/help" }))).toBe(false);
      expect(await predicate(createMockContext("test", { text: "start" }))).toBe(false);
    });
  });

  describe("media filter", () => {
    it("should filter by media type", async () => {
      const query = filter().mediaType("photo");
      const predicate = query.build();

      expect(
        await predicate(createMockContext("test", { media: { type: "photo", url: "http://example.com/photo.jpg" } }))
      ).toBe(true);
      expect(
        await predicate(createMockContext("test", { media: { type: "video", url: "http://example.com/video.mp4" } }))
      ).toBe(false);
    });
  });

  describe("custom filter", () => {
    it("should filter by custom predicate", async () => {
      const query = filter().where((ctx) => (ctx.text?.length ?? 0) > 5);
      const predicate = query.build();

      expect(await predicate(createMockContext("test", { text: "Hello World" }))).toBe(true);
      expect(await predicate(createMockContext("test", { text: "Hi" }))).toBe(false);
    });
  });

  describe("not filter", () => {
    it("should invert filter result", async () => {
      const query = filter().platform("telegram").not();
      const predicate = query.build();

      expect(await predicate(createMockContext("telegram"))).toBe(false);
      expect(await predicate(createMockContext("discord"))).toBe(true);
    });
  });

  describe("combined filters", () => {
    it("should combine filters with and", async () => {
      const query = filter()
        .platform("telegram")
        .chatType("private");
      const predicate = query.build();

      expect(
        await predicate(
          createMockContext("telegram", { chat: { id: "chat-123", type: "private" } })
        )
      ).toBe(true);
      expect(
        await predicate(
          createMockContext("telegram", { chat: { id: "chat-123", type: "group" } })
        )
      ).toBe(false);
      expect(
        await predicate(
          createMockContext("discord", { chat: { id: "chat-123", type: "private" } })
        )
      ).toBe(false);
    });
  });
});

describe("EventEmitter", () => {
  let emitter: ReturnType<typeof createEventEmitter>;

  beforeEach(() => {
    emitter = createEventEmitter();
  });

  describe("on", () => {
    it("should register event handler", () => {
      const handler = vi.fn();
      emitter.on("message:text", handler);

      // Handler is registered (we verify by emitting)
      const ctx = createMockContext("test", { text: "Hello" });
      emitter.emit("message:text", ctx);
      expect(handler).toHaveBeenCalled();
    });

    it("should call handler on emit", async () => {
      const handler = vi.fn();
      emitter.on("message:text", handler);

      const ctx = createMockContext("test", { text: "Hello" });
      await emitter.emit("message:text", ctx);

      expect(handler).toHaveBeenCalledWith(ctx);
    });

    it("should not call handler for different event", async () => {
      const handler = vi.fn();
      emitter.on("message:text", handler);

      const ctx = createMockContext("test", { text: "Hello" });
      await emitter.emit("message:media", ctx);

      expect(handler).not.toHaveBeenCalled();
    });
  });

  describe("once", () => {
    it("should call handler only once", async () => {
      const handler = vi.fn();
      emitter.once("message:text", handler);

      const ctx = createMockContext("test", { text: "Hello" });
      await emitter.emit("message:text", ctx);
      await emitter.emit("message:text", ctx);

      expect(handler).toHaveBeenCalledTimes(1);
    });
  });

  describe("off", () => {
    it("should remove event handler", async () => {
      const handler = vi.fn();
      emitter.on("message:text", handler);
      emitter.off("message:text", handler);

      // Verify handler is removed by emitting
      const ctx = createMockContext("test", { text: "Hello" });
      await emitter.emit("message:text", ctx);
      expect(handler).not.toHaveBeenCalled();
    });
  });

  describe("filter with handler", () => {
    it("should register handler with filter", async () => {
      const handler = vi.fn();

      emitter.filter("message:text").platform("telegram").do(handler);

      const telegramCtx = createMockContext("telegram", { text: "Hello" });
      const discordCtx = createMockContext("discord", { text: "Hello" });

      await emitter.emit("message:text", telegramCtx);
      expect(handler).toHaveBeenCalledTimes(1);

      await emitter.emit("message:text", discordCtx);
      expect(handler).toHaveBeenCalledTimes(1); // Not called again
    });
  });
});

describe("ExtendedEventEmitter", () => {
  let emitter: ReturnType<typeof createExtendedEventEmitter>;

  beforeEach(() => {
    emitter = createExtendedEventEmitter();
  });

  describe("onText", () => {
    it("should handle text messages", async () => {
      const handler = vi.fn();
      emitter.onText(handler);

      const ctx = createMockContext("test", { text: "Hello" });
      await emitter.emit("message:text", ctx);

      expect(handler).toHaveBeenCalledWith(ctx);
    });

    it("should not handle messages without text", async () => {
      const handler = vi.fn();
      emitter.onText(handler);

      const ctx = createMockContext("test", { text: undefined });
      await emitter.emit("message", ctx);

      expect(handler).not.toHaveBeenCalled();
    });
  });

  describe("onCommand", () => {
    it("should handle specific command", async () => {
      const handler = vi.fn();
      emitter.onCommand("start", handler);

      const ctx = createMockContext("test", { text: "/start" });
      await emitter.emit("command", ctx);

      expect(handler).toHaveBeenCalled();
    });

    it("should not handle other commands", async () => {
      const handler = vi.fn();
      emitter.onCommand("start", handler);

      const ctx = createMockContext("test", { text: "/help" });
      await emitter.emit("command", ctx);

      expect(handler).not.toHaveBeenCalled();
    });

    it("should handle command with args", async () => {
      const handler = vi.fn();
      emitter.onCommand("start", handler);

      const ctx = createMockContext("test", { text: "/start hello world" });
      await emitter.emit("command", ctx);

      expect(handler).toHaveBeenCalled();
    });
  });

  describe("onPrivate", () => {
    it("should handle private chat messages", async () => {
      const handler = vi.fn();
      emitter.onPrivate(handler);

      const ctx = createMockContext("test", { chat: { id: "chat-123", type: "private" } });
      await emitter.emit("message", ctx);

      expect(handler).toHaveBeenCalled();
    });

    it("should not handle group messages", async () => {
      const handler = vi.fn();
      emitter.onPrivate(handler);

      const ctx = createMockContext("test", { chat: { id: "chat-123", type: "group" } });
      await emitter.emit("message", ctx);

      expect(handler).not.toHaveBeenCalled();
    });
  });

  describe("onGroup", () => {
    it("should handle group chat messages", async () => {
      const handler = vi.fn();
      emitter.onGroup(handler);

      const ctx = createMockContext("test", { chat: { id: "chat-123", type: "group" } });
      await emitter.emit("message", ctx);

      expect(handler).toHaveBeenCalled();
    });

    it("should handle supergroup messages", async () => {
      const handler = vi.fn();
      emitter.onGroup(handler);

      const ctx = createMockContext("test", { chat: { id: "chat-123", type: "supergroup" } });
      await emitter.emit("message", ctx);

      expect(handler).toHaveBeenCalled();
    });
  });
});

describe("Pre-built Filters", () => {
  describe("filters.hasText", () => {
    it("should return true for text messages", () => {
      const ctx = createMockContext("test", { text: "Hello" });
      expect(filters.hasText(ctx)).toBe(true);
    });

    it("should return false for non-text messages", () => {
      const ctx = createMockContext("test", { text: undefined });
      expect(filters.hasText(ctx)).toBe(false);
    });
  });

  describe("filters.hasMedia", () => {
    it("should return true for media messages", () => {
      const ctx = createMockContext("test", { media: { type: "photo", url: "http://example.com/photo.jpg" } });
      expect(filters.hasMedia(ctx)).toBe(true);
    });

    it("should return false for non-media messages", () => {
      const ctx = createMockContext("test");
      expect(filters.hasMedia(ctx)).toBe(false);
    });
  });

  describe("filters.startsWith", () => {
    it("should return true for matching prefix", () => {
      const ctx = createMockContext("test", { text: "/start" });
      expect(filters.startsWith("/")(ctx)).toBe(true);
    });
  });

  describe("filters.contains", () => {
    it("should return true for matching substring", () => {
      const ctx = createMockContext("test", { text: "Hello world!" });
      expect(filters.contains("world")(ctx)).toBe(true);
    });
  });
});

describe("Type Guards", () => {
  describe("hasText", () => {
    it("should narrow type when text exists", () => {
      const ctx = createMockContext("test", { text: "Hello" });
      if (hasText(ctx)) {
        expect(ctx.text).toBe("Hello");
      }
    });
  });

  describe("hasMedia", () => {
    it("should narrow type when media exists", () => {
      const ctx = createMockContext("test", { media: { type: "photo", url: "http://example.com/photo.jpg" } });
      if (hasMedia(ctx)) {
        expect(ctx.media.type).toBe("photo");
      }
    });
  });

  describe("isPrivateChat", () => {
    it("should return true for private chats", () => {
      const ctx = createMockContext("test", { chat: { id: "chat-123", type: "private" } });
      expect(isPrivateChat(ctx)).toBe(true);
    });
  });

  describe("isGroupChat", () => {
    it("should return true for group chats", () => {
      const ctx = createMockContext("test", { chat: { id: "chat-123", type: "group" } });
      expect(isGroupChat(ctx)).toBe(true);
    });
  });

  describe("isReply", () => {
    it("should return true for reply messages", () => {
      const ctx = createMockContext("test", { isReply: true, replyToId: "msg-456" });
      expect(isReply(ctx)).toBe(true);
    });
  });

  describe("isForward", () => {
    it("should return true for forwarded messages", () => {
      const ctx = createMockContext("test", { isForwarded: true });
      expect(isForward(ctx)).toBe(true);
    });
  });
});

describe("Event Type Helpers", () => {
  describe("parseEventType", () => {
    it("should parse base event type", () => {
      const result = parseEventType("message:text");
      expect(result.category).toBe("message");
      expect(result.subcategory).toBe("text");
    });

    it("should parse platform-specific event", () => {
      const result = parseEventType("telegram:inline_query");
      expect(result.platform).toBe("telegram");
      expect(result.category).toBe("inline_query");
    });
  });

  describe("isPlatformEvent", () => {
    it("should return true for platform events", () => {
      expect(isPlatformEvent("telegram:inline_query")).toBe(true);
      expect(isPlatformEvent("discord:slash_command")).toBe(true);
    });

    it("should return false for base events", () => {
      expect(isPlatformEvent("message:text")).toBe(false);
      expect(isPlatformEvent("command")).toBe(false);
    });
  });

  describe("getEventPlatform", () => {
    it("should extract platform from event", () => {
      expect(getEventPlatform("telegram:inline_query")).toBe("telegram");
      expect(getEventPlatform("discord:slash_command")).toBe("discord");
    });

    it("should return undefined for base events", () => {
      expect(getEventPlatform("message:text")).toBeUndefined();
    });
  });

  describe("matchEventType", () => {
    it("should match exact event type", () => {
      expect(matchEventType("message:text", "message:text")).toBe(true);
    });

    it("should match wildcard", () => {
      expect(matchEventType("message:text", "message:*")).toBe(true);
      expect(matchEventType("message:media", "message:*")).toBe(true);
    });

    it("should not match different events", () => {
      expect(matchEventType("message:text", "message:media")).toBe(false);
    });
  });
});

describe("Convenience Filter Functions", () => {
  describe("textFilter", () => {
    it("should filter text messages", async () => {
      const predicate = textFilter().build();
      expect(await predicate(createMockContext("test", { text: "Hello" }))).toBe(true);
      expect(await predicate(createMockContext("test", { text: undefined }))).toBe(false);
    });
  });

  describe("mediaFilter", () => {
    it("should filter media messages", async () => {
      const predicate = mediaFilter().build();
      expect(
        await predicate(createMockContext("test", { media: { type: "photo", url: "http://example.com/photo.jpg" } }))
      ).toBe(true);
      expect(await predicate(createMockContext("test"))).toBe(false);
    });
  });

  describe("commandFilter", () => {
    it("should filter specific command", async () => {
      const predicate = commandFilter("start").build();
      expect(await predicate(createMockContext("test", { text: "/start" }))).toBe(true);
      expect(await predicate(createMockContext("test", { text: "/help" }))).toBe(false);
    });
  });

  describe("platformFilter", () => {
    it("should filter by platform", async () => {
      const predicate = platformFilter("telegram").build();
      expect(await predicate(createMockContext("telegram"))).toBe(true);
      expect(await predicate(createMockContext("discord"))).toBe(false);
    });
  });

  describe("privateChatFilter", () => {
    it("should filter private chats", async () => {
      const predicate = privateChatFilter().build();
      expect(
        await predicate(createMockContext("test", { chat: { id: "chat-123", type: "private" } }))
      ).toBe(true);
      expect(
        await predicate(createMockContext("test", { chat: { id: "chat-123", type: "group" } }))
      ).toBe(false);
    });
  });

  describe("groupChatFilter", () => {
    it("should filter group chats", async () => {
      const predicate = groupChatFilter().build();
      expect(
        await predicate(createMockContext("test", { chat: { id: "chat-123", type: "group" } }))
      ).toBe(true);
      expect(
        await predicate(createMockContext("test", { chat: { id: "chat-123", type: "private" } }))
      ).toBe(false);
    });
  });
});
