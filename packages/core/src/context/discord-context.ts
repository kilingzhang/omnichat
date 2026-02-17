/**
 * Discord Context Extension
 *
 * Provides Discord-specific methods and properties for the context.
 */

import type { Message, SendOptions, SendResult, UnifiedEmbed } from "../models/message.js";
import type { FullAdapter } from "../core/adapter.js";
import type { BaseContext, DiscordContextExtension } from "./types.js";
import { BaseContextImpl } from "./base-context.js";

/**
 * Discord raw message structure (from discord.js)
 */
interface DiscordRawMessage {
  // Interaction data
  interaction?: {
    id: string;
    token: string;
    commandName?: string;
    data?: { name?: string; options?: Record<string, unknown> };
    options?: Record<string, unknown>;
  };
  // Direct interaction properties
  id?: string;
  token?: string;
  commandName?: string;
  data?: { name?: string; options?: Record<string, unknown> };
  options?: Record<string, unknown>;
  // Discord.js methods
  isCommand?: () => boolean;
  isButton?: () => boolean;
  // Channel info
  channel?: {
    id: string;
    name: string;
    parentId?: string;
    isThread?: () => boolean;
    guildId?: string;
    guild?: { id: string };
  };
  // Guild info
  guildId?: string;
  guild?: { id: string };
}

/**
 * Discord message with raw data
 */
interface DiscordMessage extends Message {
  raw?: DiscordRawMessage;
}

/**
 * Discord-specific adapter interface
 */
interface DiscordAdapter extends FullAdapter {
  addRole?: (guildId: string, userId: string, roleId: string, reason?: string) => Promise<void>;
  removeRole?: (guildId: string, userId: string, roleId: string, reason?: string) => Promise<void>;
  createThread?: (
    channelId: string,
    messageId: string,
    name: string,
    autoArchiveDuration?: number
  ) => Promise<{ id: string; name: string }>;
  pinMessage?: (
    channelId: string,
    messageId: string,
    options?: { reason?: string }
  ) => Promise<{ success: boolean }>;
  unpinMessage?: (
    channelId: string,
    messageId: string
  ) => Promise<{ success: boolean }>;
}

/**
 * Discord Context implementation
 */
export class DiscordContextImpl extends BaseContextImpl implements BaseContext, DiscordContextExtension {
  // Discord-specific properties
  readonly interaction?: {
    id: string;
    token: string;
    commandName: string;
    options?: Record<string, unknown>;
  };

  readonly thread?: {
    id: string;
    name: string;
    parentId: string;
  };

  // Cached guild ID for role operations
  private _guildId?: string;

  constructor(adapter: FullAdapter, message: Message) {
    super(adapter, message);

    // Extract Discord-specific data from raw message
    const raw = (message as DiscordMessage).raw;

    // Extract interaction data (if slash command or button click)
    // Check for: raw.interaction, direct interaction properties, or discord.js methods
    if (raw?.interaction || raw?.isCommand?.() || raw?.isButton?.() ||
        (raw?.id && raw?.token && (raw?.commandName || raw?.data?.name))) {
      const interactionData = raw.interaction || raw;
      this.interaction = {
        id: interactionData.id || "",
        token: interactionData.token || "",
        commandName: interactionData.commandName || interactionData.data?.name || "",
        options: interactionData.options || interactionData.data?.options,
      };
    }

    // Extract thread info (if in thread)
    if (raw?.channel?.isThread?.()) {
      this.thread = {
        id: raw.channel.id,
        name: raw.channel.name,
        parentId: raw.channel.parentId || "",
      };
    }

    // Extract guild ID for role operations
    this._guildId = raw?.guildId || raw?.guild?.id || raw?.channel?.guildId || raw?.channel?.guild?.id;
  }

  /**
   * Add roles to the user who sent this message
   */
  async addRoles(roleIds: string | string[]): Promise<void> {
    const adapter = this.getAdapter() as DiscordAdapter;
    if (!adapter.addRole) {
      throw new Error("Adapter does not support addRole");
    }

    if (!this._guildId) {
      throw new Error("Cannot add roles outside of a guild");
    }

    const roles = Array.isArray(roleIds) ? roleIds : [roleIds];
    for (const roleId of roles) {
      await adapter.addRole(this._guildId, this.from.id, roleId);
    }
  }

  /**
   * Remove roles from the user who sent this message
   */
  async removeRoles(roleIds: string | string[]): Promise<void> {
    const adapter = this.getAdapter() as DiscordAdapter;
    if (!adapter.removeRole) {
      throw new Error("Adapter does not support removeRole");
    }

    if (!this._guildId) {
      throw new Error("Cannot remove roles outside of a guild");
    }

    const roles = Array.isArray(roleIds) ? roleIds : [roleIds];
    for (const roleId of roles) {
      await adapter.removeRole(this._guildId, this.from.id, roleId);
    }
  }

  /**
   * Create a thread from this message
   */
  async createThread(name: string): Promise<{ id: string; name: string }> {
    const adapter = this.getAdapter() as DiscordAdapter;
    if (!adapter.createThread) {
      throw new Error("Adapter does not support createThread");
    }

    // Parse message ID (format: "channelId:messageId")
    const [channelId, msgId] = this.messageId.includes(":")
      ? this.messageId.split(":")
      : [this.chatId, this.messageId];

    return adapter.createThread(channelId || this.chatId, msgId, name);
  }

  /**
   * Send a unified embed (Discord native embed)
   */
  async sendEmbed(embed: UnifiedEmbed): Promise<SendResult> {
    const adapter = this.getAdapter() as DiscordAdapter;
    if (!adapter.sendEmbed) {
      throw new Error("Adapter does not support sendEmbed");
    }

    return adapter.sendEmbed(this.chatId, embed);
  }

  /**
   * Pin this message
   */
  async pin(): Promise<void> {
    const adapter = this.getAdapter() as DiscordAdapter;
    if (!adapter.pinMessage) {
      throw new Error("Adapter does not support pinMessage");
    }

    // Parse message ID (format: "channelId:messageId")
    const [channelId, msgId] = this.messageId.includes(":")
      ? this.messageId.split(":")
      : [this.chatId, this.messageId];

    await adapter.pinMessage(channelId || this.chatId, msgId);
  }

  /**
   * Unpin this message
   */
  async unpin(): Promise<void> {
    const adapter = this.getAdapter() as DiscordAdapter;
    if (!adapter.unpinMessage) {
      throw new Error("Adapter does not support unpinMessage");
    }

    // Parse message ID (format: "channelId:messageId")
    const [channelId, msgId] = this.messageId.includes(":")
      ? this.messageId.split(":")
      : [this.chatId, this.messageId];

    await adapter.unpinMessage(channelId || this.chatId, msgId);
  }
}

/**
 * Create a Discord context
 */
export function createDiscordContext(adapter: FullAdapter, message: Message): BaseContext & DiscordContextExtension {
  return new DiscordContextImpl(adapter, message);
}

/**
 * Type guard to check if context is a Discord context
 */
export function isDiscordContext(context: BaseContext): context is BaseContext & DiscordContextExtension {
  return context.platform === "discord";
}
