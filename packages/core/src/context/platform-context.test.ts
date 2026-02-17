import { describe, it, expect, beforeEach, vi } from "vitest";
import { TelegramContextImpl, createTelegramContext, isTelegramContext } from "./telegram-context.js";
import { DiscordContextImpl, createDiscordContext, isDiscordContext } from "./discord-context.js";
import { createContext } from "./factory.js";
import { registerPlatformContexts } from "./register.js";
import type { Message, SendResult } from "../models/message.js";
import type { FullAdapter, Capabilities } from "../index.js";

// Create a mock adapter for testing
function createMockAdapter(platform: string = "test"): FullAdapter {
  return {
    platform,
    init: vi.fn(),
    send: vi.fn().mockResolvedValue({
      platform,
      messageId: `${platform}:test-msg-123`,
      chatId: "chat-123",
      timestamp: Date.now(),
    }),
    onMessage: vi.fn(),
    getCapabilities: vi.fn().mockReturnValue({
      base: { sendText: true, sendMedia: true, receive: true },
      conversation: { reply: true, edit: true, delete: true, threads: false, quote: false },
      interaction: { buttons: true, polls: false, reactions: true, stickers: false, effects: false },
      discovery: { history: false, search: false, pins: false, pinMessage: false, unpinMessage: false, memberInfo: false, memberCount: false, administrators: false, channelInfo: false },
      management: { kick: false, ban: false, mute: false, timeout: false, unban: false, channelCreate: false, channelEdit: false, channelDelete: false, permissions: false, setChatTitle: false, setChatDescription: false },
      advanced: { inline: false, deepLinks: false, createInvite: false, getInvites: false, revokeInvite: false, miniApps: false, topics: false, batch: false, payments: false, games: false, videoChat: false, stories: false, customEmoji: false, webhooks: false, menuButton: false },
    } as Capabilities),
    destroy: vi.fn(),
    reply: vi.fn().mockResolvedValue({
      platform,
      messageId: `${platform}:reply-123`,
      chatId: "chat-123",
      timestamp: Date.now(),
    } as SendResult),
    edit: vi.fn().mockResolvedValue({
      platform,
      messageId: `${platform}:edited-123`,
      chatId: "chat-123",
      timestamp: Date.now(),
    } as SendResult),
    delete: vi.fn().mockResolvedValue(undefined),
    addReaction: vi.fn().mockResolvedValue(undefined),
    sendChatAction: vi.fn().mockResolvedValue(undefined),
  } as unknown as FullAdapter;
}

// Create a Telegram mock adapter with extended methods
function createTelegramMockAdapter(): FullAdapter & Record<string, any> {
  const adapter = createMockAdapter("telegram") as FullAdapter & Record<string, any>;
  adapter.answerCallbackQuery = vi.fn().mockResolvedValue(undefined);
  adapter.editMessageReplyMarkup = vi.fn().mockResolvedValue({});
  adapter.editMessageCaption = vi.fn().mockResolvedValue({});
  adapter.sendDice = vi.fn().mockResolvedValue({
    message_id: 456,
    date: Math.floor(Date.now() / 1000),
    dice: { emoji: "🎲", value: 6 },
  });
  return adapter;
}

// Create a Discord mock adapter with extended methods
function createDiscordMockAdapter(): FullAdapter & Record<string, any> {
  const adapter = createMockAdapter("discord") as FullAdapter & Record<string, any>;
  adapter.addRole = vi.fn().mockResolvedValue(undefined);
  adapter.removeRole = vi.fn().mockResolvedValue(undefined);
  adapter.createThread = vi.fn().mockResolvedValue({ id: "thread-123", name: "Test Thread" });
  adapter.sendEmbed = vi.fn().mockResolvedValue({
    platform: "discord",
    messageId: "discord:embed-123",
    chatId: "chat-123",
    timestamp: Date.now(),
  });
  adapter.pinMessage = vi.fn().mockResolvedValue({ success: true });
  adapter.unpinMessage = vi.fn().mockResolvedValue({ success: true });
  return adapter;
}

// Create a test message
function createTestMessage(platform: string = "test", overrides: Partial<Message> = {}): Message {
  // Discord uses "channelId:messageId" format, Telegram uses "chatId:messageId"
  // Message IDs should be numeric for Telegram API calls
  const messageIdFormat = platform === "discord" || platform === "telegram"
    ? "chat-123:123"  // Use numeric message ID for proper parseInt
    : `${platform}:msg-123`;

  return {
    platform,
    type: "text",
    from: { id: "user-123", name: "Test User", username: "testuser" },
    to: { id: "chat-123", name: "Test Chat", type: "group" },
    content: { text: "Hello!" },
    messageId: messageIdFormat,
    timestamp: Date.now(),
    ...overrides,
  };
}

describe("TelegramContext", () => {
  let adapter: FullAdapter & Record<string, any>;
  let message: Message;
  let context: TelegramContextImpl;

  beforeEach(() => {
    adapter = createTelegramMockAdapter();
    message = createTestMessage("telegram");
    context = createTelegramContext(adapter, message) as TelegramContextImpl;
  });

  describe("properties", () => {
    it("should have telegram platform", () => {
      expect(context.platform).toBe("telegram");
    });

    it("should extract callback query from raw message", () => {
      const callbackMessage = createTestMessage("telegram", {
        type: "callback",
        raw: {
          id: "callback-123",
          data: "button_click",
          game_short_name: undefined,
        },
      });
      const callbackContext = createTelegramContext(adapter, callbackMessage) as TelegramContextImpl;

      expect(callbackContext.callbackQuery).toBeDefined();
      expect(callbackContext.callbackQuery?.id).toBe("callback-123");
      expect(callbackContext.callbackQuery?.data).toBe("button_click");
    });

    it("should extract inline query from raw message", () => {
      const inlineMessage = createTestMessage("telegram", {
        raw: {
          inline_query: {
            id: "inline-123",
            query: "search term",
            offset: "0",
          },
        },
      });
      const inlineContext = createTelegramContext(adapter, inlineMessage) as TelegramContextImpl;

      expect(inlineContext.inlineQuery).toBeDefined();
      expect(inlineContext.inlineQuery?.id).toBe("inline-123");
      expect(inlineContext.inlineQuery?.query).toBe("search term");
    });

    it("should extract forum topic from raw message", () => {
      const forumMessage = createTestMessage("telegram", {
        raw: {
          message_thread_id: 42,
          is_topic_message: true,
          forum_topic_created: { name: "Test Topic" },
        },
      });
      const forumContext = createTelegramContext(adapter, forumMessage) as TelegramContextImpl;

      expect(forumContext.forumTopic).toBeDefined();
      expect(forumContext.forumTopic?.id).toBe(42);
      expect(forumContext.forumTopic?.name).toBe("Test Topic");
    });
  });

  describe("methods", () => {
    describe("answerCallbackQuery", () => {
      it("should throw if no callback query", async () => {
        await expect(context.answerCallbackQuery("test")).rejects.toThrow("No callback query");
      });

      it("should call adapter.answerCallbackQuery with correct params", async () => {
        const callbackMessage = createTestMessage("telegram", {
          type: "callback",
          raw: { id: "cb-123", data: "test" },
        });
        const callbackContext = createTelegramContext(adapter, callbackMessage) as TelegramContextImpl;

        await callbackContext.answerCallbackQuery("Done!", true);

        expect(adapter.answerCallbackQuery).toHaveBeenCalledWith("cb-123", {
          text: "Done!",
          showAlert: true,
        });
      });
    });

    describe("editInlineKeyboard", () => {
      it("should call adapter.editMessageReplyMarkup", async () => {
        const buttons = [[{ text: "Button 1", data: "btn1" }]];

        await context.editInlineKeyboard(buttons);

        expect(adapter.editMessageReplyMarkup).toHaveBeenCalledWith(
          "chat-123",
          123, // parsed from "chat-123:msg-123"
          expect.objectContaining({
            inline_keyboard: [[{ text: "Button 1", callback_data: "btn1" }]],
          })
        );
      });
    });

    describe("editCaption", () => {
      it("should call adapter.editMessageCaption", async () => {
        await context.editCaption("New caption");

        expect(adapter.editMessageCaption).toHaveBeenCalledWith(
          "chat-123",
          123,
          "New caption"
        );
      });
    });

    describe("sendDice", () => {
      it("should call adapter.sendDice with default emoji", async () => {
        const result = await context.sendDice();

        expect(adapter.sendDice).toHaveBeenCalledWith("chat-123", { emoji: "🎲" });
        expect(result.messageId).toBe("chat-123:456");
      });

      it("should call adapter.sendDice with custom valid emoji", async () => {
        await context.sendDice("🎯");

        expect(adapter.sendDice).toHaveBeenCalledWith("chat-123", { emoji: "🎯" });
      });

      it("should fallback to default emoji for invalid emoji", async () => {
        await context.sendDice("🚀"); // Not a valid dice emoji

        expect(adapter.sendDice).toHaveBeenCalledWith("chat-123", { emoji: "🎲" });
      });
    });
  });

  describe("type guard", () => {
    it("should return true for telegram context", () => {
      expect(isTelegramContext(context)).toBe(true);
    });

    it("should return false for non-telegram context", () => {
      const discordAdapter = createDiscordMockAdapter();
      const discordContext = createDiscordContext(discordAdapter, createTestMessage("discord"));
      expect(isTelegramContext(discordContext)).toBe(false);
    });
  });
});

describe("DiscordContext", () => {
  let adapter: FullAdapter & Record<string, any>;
  let message: Message;
  let context: DiscordContextImpl;

  beforeEach(() => {
    adapter = createDiscordMockAdapter();
    message = createTestMessage("discord");
    context = createDiscordContext(adapter, message) as DiscordContextImpl;
  });

  describe("properties", () => {
    it("should have discord platform", () => {
      expect(context.platform).toBe("discord");
    });

    it("should extract interaction from raw message", () => {
      const interactionMessage = createTestMessage("discord", {
        raw: {
          id: "interaction-123",
          token: "token-abc",
          commandName: "ping",
          options: { arg1: "value1" },
        },
      });
      const interactionContext = createDiscordContext(adapter, interactionMessage) as DiscordContextImpl;

      expect(interactionContext.interaction).toBeDefined();
      expect(interactionContext.interaction?.id).toBe("interaction-123");
      expect(interactionContext.interaction?.token).toBe("token-abc");
      expect(interactionContext.interaction?.commandName).toBe("ping");
    });

    it("should extract thread from raw message", () => {
      const threadMessage = createTestMessage("discord", {
        raw: {
          channel: {
            isThread: () => true,
            id: "thread-456",
            name: "Discussion Thread",
            parentId: "parent-789",
          },
        },
      });
      const threadContext = createDiscordContext(adapter, threadMessage) as DiscordContextImpl;

      expect(threadContext.thread).toBeDefined();
      expect(threadContext.thread?.id).toBe("thread-456");
      expect(threadContext.thread?.name).toBe("Discussion Thread");
      expect(threadContext.thread?.parentId).toBe("parent-789");
    });
  });

  describe("methods", () => {
    describe("addRoles", () => {
      it("should call adapter.addRole for each role", async () => {
        // Set up guild context using unknown for accessing private property
        (context as unknown as Record<string, unknown>)["_guildId"] = "guild-123";

        await context.addRoles(["role-1", "role-2"]);

        expect(adapter.addRole).toHaveBeenCalledTimes(2);
        expect(adapter.addRole).toHaveBeenCalledWith("guild-123", "user-123", "role-1");
        expect(adapter.addRole).toHaveBeenCalledWith("guild-123", "user-123", "role-2");
      });

      it("should throw if no guild context", async () => {
        await expect(context.addRoles("role-1")).rejects.toThrow("Cannot add roles outside of a guild");
      });

      it("should accept single role as string", async () => {
        (context as unknown as Record<string, unknown>)["_guildId"] = "guild-123";

        await context.addRoles("role-single");

        expect(adapter.addRole).toHaveBeenCalledTimes(1);
        expect(adapter.addRole).toHaveBeenCalledWith("guild-123", "user-123", "role-single");
      });
    });

    describe("removeRoles", () => {
      it("should call adapter.removeRole for each role", async () => {
        (context as unknown as Record<string, unknown>)["_guildId"] = "guild-123";

        await context.removeRoles(["role-1"]);

        expect(adapter.removeRole).toHaveBeenCalledWith("guild-123", "user-123", "role-1");
      });
    });

    describe("createThread", () => {
      it("should call adapter.createThread with correct params", async () => {
        const result = await context.createThread("New Thread");

        expect(adapter.createThread).toHaveBeenCalledWith(
          "chat-123", // channelId from messageId format "chat-123:123"
          "123", // messageId parsed
          "New Thread"
        );
        expect(result).toEqual({ id: "thread-123", name: "Test Thread" });
      });
    });

    describe("sendEmbed", () => {
      it("should call adapter.sendEmbed", async () => {
        const embed = { title: "Test", description: "Embed description" };

        await context.sendEmbed(embed);

        expect(adapter.sendEmbed).toHaveBeenCalledWith("chat-123", embed);
      });
    });

    describe("pin/unpin", () => {
      it("should call adapter.pinMessage", async () => {
        await context.pin();

        expect(adapter.pinMessage).toHaveBeenCalledWith("chat-123", "123");
      });

      it("should call adapter.unpinMessage", async () => {
        await context.unpin();

        expect(adapter.unpinMessage).toHaveBeenCalledWith("chat-123", "123");
      });
    });
  });

  describe("type guard", () => {
    it("should return true for discord context", () => {
      expect(isDiscordContext(context)).toBe(true);
    });

    it("should return false for non-discord context", () => {
      const telegramContext = createTelegramContext(createTelegramMockAdapter(), createTestMessage("telegram"));
      expect(isDiscordContext(telegramContext)).toBe(false);
    });
  });
});

describe("Platform Context Registration", () => {
  it("should create Telegram context with telegram extension", () => {
    // Register platforms
    registerPlatformContexts();

    const adapter = createTelegramMockAdapter();
    const message = createTestMessage("telegram", {
      raw: { id: "cb-123", data: "test" },
    });

    const context = createContext(adapter, message);

    expect(context.platform).toBe("telegram");
    expect(context.telegram).toBeDefined();
  });

  it("should create Discord context with discord extension", () => {
    registerPlatformContexts();

    const adapter = createDiscordMockAdapter();
    const message = createTestMessage("discord");

    const context = createContext(adapter, message);

    expect(context.platform).toBe("discord");
    expect(context.discord).toBeDefined();
  });

  it("should create base context for unknown platform", () => {
    registerPlatformContexts();

    const adapter = createMockAdapter("unknown");
    const message = createTestMessage("unknown");

    const context = createContext(adapter, message);

    expect(context.platform).toBe("unknown");
    expect(context.telegram).toBeUndefined();
    expect(context.discord).toBeUndefined();
  });
});
