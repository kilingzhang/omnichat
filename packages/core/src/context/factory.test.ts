import { describe, it, expect, beforeEach, vi } from "vitest";
import { createContext, registerContextCreator, extendContext } from "./factory.js";
import type { Message, SendContent, SendOptions, SendResult } from "../models/message.js";
import type { FullAdapter, BaseContext, Capabilities } from "../index.js";

/**
 * Extended context type for testing custom properties
 */
interface ExtendedTestContext extends BaseContext {
  customProp?: string;
  customMethod?: () => number;
}

// Create a mock adapter for testing
function createMockAdapter(platform: string = "test"): FullAdapter {
  return {
    platform,
    init: vi.fn(),
    send: vi.fn().mockResolvedValue({
      platform,
      messageId: "test-msg-123",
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
      messageId: "reply-123",
      chatId: "chat-123",
      timestamp: Date.now(),
    } as SendResult),
  } as unknown as FullAdapter;
}

// Create a test message
function createTestMessage(platform: string = "test"): Message {
  return {
    platform,
    type: "text",
    from: { id: "user-123", name: "Test User" },
    to: { id: "chat-123", name: "Test Chat", type: "group" },
    content: { text: "Hello!" },
    messageId: "msg-123",
    timestamp: Date.now(),
  };
}

describe("Context Factory", () => {
  describe("createContext", () => {
    it("should create a base context for unknown platform", () => {
      const adapter = createMockAdapter();
      const message = createTestMessage();
      const context = createContext(adapter, message);

      expect(context.platform).toBe("test");
      expect(context.messageId).toBe("msg-123");
      expect(context.chatId).toBe("chat-123");
    });

    it("should use registered creator for platform", () => {
      // Register a custom creator
      const customCreator = vi.fn((adapter, message) => {
        const base = {
          platform: message.platform,
          messageId: message.messageId,
          chatId: message.to.id,
          from: { id: message.from.id, name: message.from.name || "Unknown" },
          timestamp: message.timestamp,
          reply: async () => ({ platform: "custom", messageId: "custom-123", chatId: "chat-123", timestamp: Date.now() }),
          edit: async () => ({ platform: "custom", messageId: "custom-123", chatId: "chat-123", timestamp: Date.now() }),
          delete: async () => {},
          react: async () => {},
          typing: async () => {},
          sendText: async () => ({ platform: "custom", messageId: "custom-123", chatId: "chat-123", timestamp: Date.now() }),
          sendPhoto: async () => ({ platform: "custom", messageId: "custom-123", chatId: "chat-123", timestamp: Date.now() }),
          getAdapter: () => adapter,
          // Custom extension
          customMethod: () => "custom result",
        } as BaseContext & { customMethod: () => string };
        return base;
      });

      registerContextCreator("custom-platform", customCreator);

      const adapter = createMockAdapter("custom-platform");
      const message = createTestMessage("custom-platform");
      const context = createContext(adapter, message);

      expect(customCreator).toHaveBeenCalledWith(adapter, message);
      expect(context.platform).toBe("custom-platform");
    });
  });

  describe("extendContext", () => {
    it("should extend context with additional properties", () => {
      const adapter = createMockAdapter();
      const message = createTestMessage();
      const baseContext = createContext(adapter, message);

      const extended = extendContext(baseContext, {
        customProp: "custom value",
        customMethod: () => 42,
      });

      expect(extended.platform).toBe("test");
      expect((extended as ExtendedTestContext).customProp).toBe("custom value");
      expect((extended as ExtendedTestContext).customMethod!()).toBe(42);
    });

    it("should preserve original context methods", async () => {
      const adapter = createMockAdapter();
      const message = createTestMessage();
      const baseContext = createContext(adapter, message);

      const extended = extendContext(baseContext, {
        extra: "data",
      });

      // Original methods should still work
      await extended.reply({ text: "test" });
      expect(adapter.reply).toHaveBeenCalled();
    });
  });

  describe("registerContextCreator", () => {
    it("should register and use custom creator", () => {
      const customCreator = vi.fn((adapter, message) => {
        return {
          platform: "registered",
          messageId: message.messageId,
          chatId: message.to.id,
          from: { id: message.from.id, name: message.from.name || "Unknown" },
          timestamp: message.timestamp,
          reply: async () => ({ platform: "registered", messageId: "r-123", chatId: "chat-123", timestamp: Date.now() }),
          edit: async () => ({ platform: "registered", messageId: "r-123", chatId: "chat-123", timestamp: Date.now() }),
          delete: async () => {},
          react: async () => {},
          typing: async () => {},
          sendText: async () => ({ platform: "registered", messageId: "r-123", chatId: "chat-123", timestamp: Date.now() }),
          sendPhoto: async () => ({ platform: "registered", messageId: "r-123", chatId: "chat-123", timestamp: Date.now() }),
          getAdapter: () => adapter,
        } as BaseContext;
      });

      registerContextCreator("registered-platform", customCreator);

      const adapter = createMockAdapter("registered-platform");
      const message = createTestMessage("registered-platform");
      const context = createContext(adapter, message);

      expect(customCreator).toHaveBeenCalled();
      expect(context.platform).toBe("registered");
    });
  });
});
