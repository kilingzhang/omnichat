import { describe, it, expect } from "vitest";
import { Capabilities, defaultCapabilities, mergeCapabilities, hasCapability } from "../models/capabilities.js";

/**
 * Helper to create test capabilities with specific values
 */
function createTestCapabilities(options: {
  base?: { sendText?: boolean; sendMedia?: boolean; receive?: boolean };
  conversation?: { reply?: boolean; edit?: boolean; delete?: boolean; threads?: boolean; quote?: boolean };
  interaction?: { buttons?: boolean; polls?: boolean; reactions?: boolean; stickers?: boolean; effects?: boolean };
  discovery?: { history?: boolean; search?: boolean; pins?: boolean; memberInfo?: boolean; channelInfo?: boolean };
  management?: { kick?: boolean; ban?: boolean; timeout?: boolean; channelCreate?: boolean; channelEdit?: boolean; channelDelete?: boolean; permissions?: boolean };
} = {}): Capabilities {
  return {
    base: {
      sendText: options.base?.sendText ?? false,
      sendMedia: options.base?.sendMedia ?? false,
      receive: options.base?.receive ?? false,
    },
    conversation: {
      reply: options.conversation?.reply ?? false,
      edit: options.conversation?.edit ?? false,
      delete: options.conversation?.delete ?? false,
      threads: options.conversation?.threads ?? false,
      quote: options.conversation?.quote ?? false,
    },
    interaction: {
      buttons: options.interaction?.buttons ?? false,
      polls: options.interaction?.polls ?? false,
      reactions: options.interaction?.reactions ?? false,
      stickers: options.interaction?.stickers ?? false,
      effects: options.interaction?.effects ?? false,
    },
    discovery: {
      history: options.discovery?.history ?? false,
      search: options.discovery?.search ?? false,
      pins: options.discovery?.pins ?? false,
      pinMessage: false,
      unpinMessage: false,
      memberInfo: options.discovery?.memberInfo ?? false,
      memberCount: false,
      administrators: false,
      channelInfo: options.discovery?.channelInfo ?? false,
    },
    management: {
      kick: options.management?.kick ?? false,
      ban: options.management?.ban ?? false,
      mute: false,
      timeout: options.management?.timeout ?? false,
      unban: false,
      channelCreate: options.management?.channelCreate ?? false,
      channelEdit: options.management?.channelEdit ?? false,
      channelDelete: options.management?.channelDelete ?? false,
      permissions: options.management?.permissions ?? false,
      setChatTitle: false,
      setChatDescription: false,
    },
    advanced: {
      inline: false,
      deepLinks: false,
      createInvite: false,
      getInvites: false,
      revokeInvite: false,
      miniApps: false,
      topics: false,
      batch: false,
      payments: false,
      games: false,
      videoChat: false,
      stories: false,
      customEmoji: false,
      webhooks: false,
      menuButton: false,
    },
  };
}

describe("Capabilities", () => {
  describe("defaultCapabilities", () => {
    it("should have all capabilities set to false", () => {
      expect(defaultCapabilities.base.sendText).toBe(false);
      expect(defaultCapabilities.base.sendMedia).toBe(false);
      expect(defaultCapabilities.base.receive).toBe(false);

      expect(defaultCapabilities.conversation.reply).toBe(false);
      expect(defaultCapabilities.conversation.edit).toBe(false);
      expect(defaultCapabilities.conversation.delete).toBe(false);
      expect(defaultCapabilities.conversation.threads).toBe(false);
      expect(defaultCapabilities.conversation.quote).toBe(false);

      expect(defaultCapabilities.interaction.buttons).toBe(false);
      expect(defaultCapabilities.interaction.polls).toBe(false);
      expect(defaultCapabilities.interaction.reactions).toBe(false);
      expect(defaultCapabilities.interaction.stickers).toBe(false);
      expect(defaultCapabilities.interaction.effects).toBe(false);

      expect(defaultCapabilities.discovery.history).toBe(false);
      expect(defaultCapabilities.discovery.search).toBe(false);
      expect(defaultCapabilities.discovery.pins).toBe(false);
      expect(defaultCapabilities.discovery.memberInfo).toBe(false);
      expect(defaultCapabilities.discovery.channelInfo).toBe(false);

      expect(defaultCapabilities.management.kick).toBe(false);
      expect(defaultCapabilities.management.ban).toBe(false);
      expect(defaultCapabilities.management.timeout).toBe(false);
      expect(defaultCapabilities.management.channelCreate).toBe(false);
      expect(defaultCapabilities.management.channelEdit).toBe(false);
      expect(defaultCapabilities.management.channelDelete).toBe(false);
      expect(defaultCapabilities.management.permissions).toBe(false);
    });
  });

  describe("mergeCapabilities", () => {
    it("should merge two capability sets", () => {
      const caps1: Partial<Capabilities> = {
        base: { sendText: true, sendMedia: true, receive: true },
      };
      const caps2: Partial<Capabilities> = {
        interaction: { buttons: true, reactions: true },
      };

      const result = mergeCapabilities(caps1, caps2);

      expect(result.base.sendText).toBe(true);
      expect(result.base.sendMedia).toBe(true);
      expect(result.base.receive).toBe(true);
      expect(result.interaction.buttons).toBe(true);
      expect(result.interaction.reactions).toBe(true);
      expect(result.interaction.polls).toBe(false); // From default
    });

    it("should merge multiple capability sets", () => {
      const caps1: Partial<Capabilities> = {
        base: { sendText: true },
      };
      const caps2: Partial<Capabilities> = {
        base: { sendMedia: true },
      };
      const caps3: Partial<Capabilities> = {
        base: { receive: true },
      };

      const result = mergeCapabilities(caps1, caps2, caps3);

      expect(result.base.sendText).toBe(true);
      expect(result.base.sendMedia).toBe(true);
      expect(result.base.receive).toBe(true);
    });

    it("should override capabilities in order", () => {
      const caps1: Partial<Capabilities> = {
        base: { sendText: true },
      };
      const caps2: Partial<Capabilities> = {
        base: { sendText: false },
      };

      const result = mergeCapabilities(caps1, caps2);

      expect(result.base.sendText).toBe(false);
    });

    it("should return default capabilities when no arguments", () => {
      const result = mergeCapabilities();
      expect(result).toEqual(defaultCapabilities);
    });

    it("should not mutate input objects", () => {
      const caps1: Partial<Capabilities> = {
        base: { sendText: true, sendMedia: false, receive: false },
      };
      const caps2: Partial<Capabilities> = {
        base: { sendMedia: true },
      };

      const result = mergeCapabilities(caps1, caps2);

      expect(caps1.base.sendMedia).toBe(false);
      expect(caps1.base.sendText).toBe(true);
      expect(result.base.sendMedia).toBe(true);
      expect(result.base.sendText).toBe(true);
    });
  });

  describe("hasCapability", () => {
    it("should return true for enabled capability", () => {
      const caps = createTestCapabilities({ base: { sendText: true } });

      const result = hasCapability(caps, "base", "sendText");
      expect(result).toBe(true);
    });

    it("should return false for disabled capability", () => {
      const caps = createTestCapabilities({ base: { sendText: true } });

      const result = hasCapability(caps, "base", "sendMedia");
      expect(result).toBe(false);
    });

    it("should return false for non-existent capability", () => {
      const caps = createTestCapabilities({ base: { sendText: true } });

      const result = hasCapability(caps, "base", "nonExistent" as keyof typeof caps.base);
      expect(result).toBe(false);
    });

    it("should return false for non-existent category", () => {
      const caps = createTestCapabilities();

      const result = hasCapability(caps, "nonExistent" as keyof Capabilities, "sendText");
      expect(result).toBe(false);
    });

    it("should check all capability categories", () => {
      const caps = createTestCapabilities({
        base: { sendText: true },
        conversation: { reply: true },
        interaction: { buttons: true },
        discovery: { history: true },
        management: { kick: true },
      });

      expect(hasCapability(caps, "base", "sendText")).toBe(true);
      expect(hasCapability(caps, "conversation", "reply")).toBe(true);
      expect(hasCapability(caps, "interaction", "buttons")).toBe(true);
      expect(hasCapability(caps, "discovery", "history")).toBe(true);
      expect(hasCapability(caps, "management", "kick")).toBe(true);

      expect(hasCapability(caps, "base", "sendMedia")).toBe(false);
      expect(hasCapability(caps, "conversation", "edit")).toBe(false);
      expect(hasCapability(caps, "interaction", "polls")).toBe(false);
      expect(hasCapability(caps, "discovery", "search")).toBe(false);
      expect(hasCapability(caps, "management", "ban")).toBe(false);
    });
  });
});
