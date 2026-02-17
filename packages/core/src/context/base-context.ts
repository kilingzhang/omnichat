/**
 * Base Context Implementation
 *
 * Provides the core context functionality that all platform-specific
 * contexts extend from.
 */

import type { Message, SendContent, SendOptions, SendResult, MediaType, UnifiedEmbed, ChatInfo } from "../models/message.js";
import type { FullAdapter } from "../core/adapter.js";
import type {
  BaseContext,
  ContextUser,
  ContextMedia,
  ContextChat,
} from "./types.js";
import { CapabilityNotSupportedError } from "../errors/index.js";

/**
 * Base context implementation
 *
 * This class provides the core functionality for all context objects.
 * Platform-specific contexts should extend this class and add their
 * own methods and properties.
 */
export abstract class BaseContextImpl implements BaseContext {
  readonly platform: string;
  readonly messageId: string;
  readonly chatId: string;
  readonly chat?: ContextChat;
  readonly from: ContextUser;
  readonly message?: Message;
  readonly text?: string;
  readonly media?: ContextMedia;
  readonly timestamp: number;
  readonly isForwarded?: boolean;
  readonly isReply?: boolean;
  readonly replyToId?: string;

  protected readonly adapter: FullAdapter;

  constructor(adapter: FullAdapter, message: Message) {
    this.adapter = adapter;
    this.platform = message.platform;
    this.messageId = message.messageId;
    this.chatId = message.to.id;
    this.from = this.extractUser(message.from);
    this.message = message;
    this.timestamp = message.timestamp;

    // Extract text content
    if (message.type === "text" && message.content) {
      this.text = message.content.text;
    }

    // Extract media content
    if (message.type === "media" && message.content) {
      this.media = this.extractMedia(message);
    }

    // Extract sticker content
    if (message.type === "sticker" && message.content?.stickerId) {
      this.media = {
        type: "sticker",
        fileId: message.content.stickerId,
      };
    }

    // Extract chat info
    this.chat = this.extractChat(message);

    // Extract reply info
    if (message.replyTo) {
      this.isReply = true;
      this.replyToId = message.replyTo.messageId;
    }

    // Forwarded status can be determined from raw data if needed by platform context
  }

  /**
   * Reply to this message
   */
  async reply(content: SendContent, options?: SendOptions): Promise<SendResult> {
    // Use the reply method if available, otherwise fall back to send
    if (this.adapter.reply) {
      return this.adapter.reply(this.chatId, this.messageId, content, options);
    }

    // Fallback: send with reply-to hint
    return this.adapter.send(this.chatId, content, {
      ...options,
      replyToMessageId: this.messageId,
    });
  }

  /**
   * Edit this message
   */
  async edit(newContent: SendContent): Promise<SendResult> {
    if (!this.adapter.edit) {
      throw new CapabilityNotSupportedError(this.platform, "edit");
    }

    const text = typeof newContent === "string" ? newContent : newContent.text;
    if (!text) {
      throw new Error("Edit requires text content");
    }

    return this.adapter.edit(this.chatId, this.messageId, text);
  }

  /**
   * Delete this message
   */
  async delete(): Promise<void> {
    if (!this.adapter.delete) {
      throw new CapabilityNotSupportedError(this.platform, "delete");
    }

    return this.adapter.delete(this.chatId, this.messageId);
  }

  /**
   * React to this message
   */
  async react(emoji: string): Promise<void> {
    if (!this.adapter.addReaction) {
      throw new CapabilityNotSupportedError(this.platform, "reactions");
    }

    return this.adapter.addReaction(this.chatId, this.messageId, emoji);
  }

  /**
   * Send typing indicator
   */
  async typing(): Promise<void> {
    if (this.adapter.sendChatAction) {
      await this.adapter.sendChatAction(this.chatId, "typing");
    }
    // Silently ignore if not supported
  }

  /**
   * Send text message (convenience method)
   */
  async sendText(text: string, options?: SendOptions): Promise<SendResult> {
    return this.reply({ text }, options);
  }

  /**
   * Send photo (convenience method)
   */
  async sendPhoto(url: string, caption?: string, options?: SendOptions): Promise<SendResult> {
    return this.reply(
      {
        mediaUrl: url,
        mediaType: "image" as MediaType,
        text: caption,
      },
      options
    );
  }

  /**
   * Send unified embed message
   * Automatically falls back to plain text if adapter doesn't support embeds
   */
  async sendEmbed(embed: UnifiedEmbed, options?: SendOptions): Promise<SendResult> {
    // If adapter supports sendEmbed, use it
    if (this.adapter.sendEmbed) {
      return this.adapter.sendEmbed(this.chatId, embed, options);
    }

    // Fallback: convert embed to plain text
    const text = this.embedToText(embed);
    return this.reply({ text }, options);
  }

  /**
   * Convert embed to plain text (fallback for adapters without embed support)
   */
  protected embedToText(embed: UnifiedEmbed): string {
    const parts: string[] = [];

    // Author
    if (embed.author) {
      if (embed.author.url) {
        parts.push(`[${embed.author.name}](${embed.author.url})`);
      } else {
        parts.push(`**${embed.author.name}**`);
      }
    }

    // Title
    if (embed.title) {
      if (embed.url) {
        parts.push(`\n**[${embed.title}](${embed.url})**`);
      } else {
        parts.push(`\n**${embed.title}**`);
      }
    }

    // Description
    if (embed.description) {
      parts.push(`\n${embed.description}`);
    }

    // Fields
    if (embed.fields && embed.fields.length > 0) {
      parts.push("");
      for (const field of embed.fields) {
        parts.push(`**${field.name}**: ${field.value}`);
      }
    }

    // Image URL (as link)
    if (embed.image?.url) {
      parts.push(`\n📷 [Image](${embed.image.url})`);
    }

    // Footer
    if (embed.footer) {
      parts.push(`\n_${embed.footer.text}_`);
    }

    // Timestamp
    if (embed.timestamp) {
      const date = typeof embed.timestamp === "string" ? new Date(embed.timestamp) : embed.timestamp;
      parts.push(`_${date.toLocaleString()}_`);
    }

    return parts.join("\n").trim();
  }

  /**
   * Get unified chat information
   * Returns cached context info if adapter doesn't implement getChatInfo
   */
  async getChatInfo(): Promise<ChatInfo> {
    // If adapter supports getChatInfo, use it
    if (this.adapter.getChatInfo) {
      return this.adapter.getChatInfo(this.chatId);
    }

    // Fallback: return cached context info
    return {
      id: this.chatId,
      title: this.chat?.title,
      username: this.chat?.username,
      type: this.chat?.type || "private",
      description: undefined,
      memberCount: undefined,
      avatar: undefined,
    };
  }

  /**
   * Get the underlying adapter
   */
  getAdapter(): FullAdapter {
    return this.adapter;
  }

  // === Protected Helper Methods ===

  /**
   * Extract user info from message participant
   */
  protected extractUser(participant: { id: string; name?: string; username?: string; avatar?: string }): ContextUser {
    return {
      id: participant.id,
      name: participant.name || "Unknown",
      username: participant.username,
      avatar: participant.avatar,
    };
  }

  /**
   * Extract media info from message
   */
  protected extractMedia(message: Message): ContextMedia | undefined {
    const content = message.content;
    if (!content) return undefined;

    // Determine media type from content.mediaType
    let type: ContextMedia["type"] = "document";
    if (content.mediaType === "image") {
      type = "photo";
    } else if (content.mediaType === "video") {
      type = "video";
    } else if (content.mediaType === "audio") {
      type = "audio";
    } else if (message.type === "sticker") {
      type = "sticker";
    }

    return {
      type,
      url: content.mediaUrl,
      caption: content.text,
    };
  }

  /**
   * Extract chat info from message
   */
  protected extractChat(message: Message): ContextChat | undefined {
    const to = message.to;

    // Determine chat type from participant type
    let type: ContextChat["type"] = "private";
    if (to.type === "channel") {
      type = "channel";
    } else if (to.type === "group") {
      type = "group";
    }
    // Note: "supergroup" is not in TargetType, platform contexts can override

    return {
      id: to.id,
      type,
      title: to.name,
      username: to.username,
    };
  }
}

/**
 * Create a simple base context (for testing or simple use cases)
 */
export function createBaseContext(adapter: FullAdapter, message: Message): BaseContext {
  return new (class extends BaseContextImpl {
    constructor() {
      super(adapter, message);
    }
  })();
}
