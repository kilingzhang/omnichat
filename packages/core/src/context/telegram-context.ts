/**
 * Telegram Context Extension
 *
 * Provides Telegram-specific methods and properties for the context.
 */

import type { Message, SendResult } from "../models/message.js";
import type { FullAdapter } from "../core/adapter.js";
import type { BaseContext, TelegramContextExtension } from "./types.js";
import { BaseContextImpl } from "./base-context.js";

/**
 * Telegram raw message structure (from Telegram Bot API)
 */
interface TelegramRawMessage {
  // Inline query
  inline_query?: {
    id: string;
    query?: string;
    offset?: string;
  };
  // Callback query
  callback_query?: {
    id: string;
    data?: string;
    game_short_name?: string;
  };
  // Direct callback query properties
  id?: string;
  data?: string;
  game_short_name?: string;
  // Forum topic
  message_thread_id?: number;
  forum_topic_created?: {
    name: string;
  };
  is_topic_message?: boolean;
}

/**
 * Telegram message with raw data
 */
interface TelegramMessage extends Message {
  raw?: TelegramRawMessage;
}

/**
 * Telegram send dice result
 */
interface TelegramDiceResult {
  message_id: number;
  date: number;
}

/**
 * Telegram inline keyboard markup
 */
interface TelegramInlineKeyboardMarkup {
  inline_keyboard: Array<Array<{
    text: string;
    callback_data: string;
  }>>;
}

/**
 * Telegram-specific adapter interface
 */
interface TelegramAdapter extends FullAdapter {
  answerCallbackQuery?: (
    callbackQueryId: string,
    options?: { text?: string; showAlert?: boolean }
  ) => Promise<void>;
  editMessageCaption?: (
    chatId: string,
    messageId: number,
    caption: string,
    options?: Record<string, unknown>
  ) => Promise<unknown>;
  editMessageReplyMarkup?: (
    chatId: string,
    messageId: number,
    replyMarkup: TelegramInlineKeyboardMarkup
  ) => Promise<unknown>;
  sendDice?: (chatId: string, options?: { emoji?: string }) => Promise<TelegramDiceResult>;
}

/**
 * Telegram Context implementation
 */
export class TelegramContextImpl extends BaseContextImpl implements BaseContext, TelegramContextExtension {
  // Telegram-specific properties
  readonly inlineQuery?: {
    id: string;
    query: string;
    offset: string;
  };

  readonly callbackQuery?: {
    id: string;
    data?: string;
    gameShortName?: string;
  };

  readonly forumTopic?: {
    id: number;
    name: string;
  };

  constructor(adapter: FullAdapter, message: Message) {
    super(adapter, message);

    // Extract Telegram-specific data from raw message
    const raw = (message as TelegramMessage).raw;

    // Extract inline query data (if present)
    if (raw?.inline_query) {
      this.inlineQuery = {
        id: raw.inline_query.id,
        query: raw.inline_query.query || "",
        offset: raw.inline_query.offset || "",
      };
    }

    // Extract callback query data (if present)
    if (raw?.callback_query) {
      this.callbackQuery = {
        id: raw.callback_query.id,
        data: raw.callback_query.data,
        gameShortName: raw.callback_query.game_short_name,
      };
    } else if (message.type === "callback" && raw?.id) {
      // Message was created from callback query
      this.callbackQuery = {
        id: raw.id,
        data: raw.data,
        gameShortName: raw.game_short_name,
      };
    }

    // Extract forum topic info (if in forum)
    if (raw?.message_thread_id && raw?.forum_topic_created) {
      this.forumTopic = {
        id: raw.message_thread_id,
        name: raw.forum_topic_created.name,
      };
    } else if (raw?.is_topic_message && raw?.message_thread_id) {
      this.forumTopic = {
        id: raw.message_thread_id,
        name: raw?.forum_topic_created?.name || "",
      };
    }
  }

  /**
   * Answer a callback query
   * This removes the loading state from the button and optionally shows a toast/alert.
   */
  async answerCallbackQuery(text?: string, showAlert?: boolean): Promise<void> {
    if (!this.callbackQuery) {
      throw new Error("No callback query to answer. This method can only be used in callback query contexts.");
    }

    const adapter = this.getAdapter() as TelegramAdapter;
    if (!adapter.answerCallbackQuery) {
      throw new Error("Adapter does not support answerCallbackQuery");
    }

    await adapter.answerCallbackQuery(this.callbackQuery.id, {
      text,
      showAlert: showAlert || false,
    });
  }

  /**
   * Edit the inline keyboard of the message
   */
  async editInlineKeyboard(
    buttons: Array<Array<{ text: string; data: string }>>
  ): Promise<SendResult> {
    const adapter = this.getAdapter() as TelegramAdapter;
    if (!adapter.editMessageReplyMarkup) {
      throw new Error("Adapter does not support editMessageReplyMarkup");
    }

    // Parse chatId and messageId from the compound format
    const [chatId, msgId] = this.messageId.split(":");
    if (!chatId || !msgId) {
      throw new Error(`Invalid messageId format: ${this.messageId}`);
    }

    await adapter.editMessageReplyMarkup(chatId, parseInt(msgId, 10), {
      inline_keyboard: buttons.map((row) =>
        row.map((btn) => ({
          text: btn.text,
          callback_data: btn.data,
        }))
      ),
    });

    return {
      platform: this.platform,
      messageId: this.messageId,
      chatId: this.chatId,
      timestamp: Date.now(),
    };
  }

  /**
   * Edit the caption of a media message
   */
  async editCaption(caption: string): Promise<SendResult> {
    const adapter = this.getAdapter() as TelegramAdapter;
    if (!adapter.editMessageCaption) {
      throw new Error("Adapter does not support editMessageCaption");
    }

    // Parse chatId and messageId from the compound format
    const [chatId, msgId] = this.messageId.split(":");
    if (!chatId || !msgId) {
      throw new Error(`Invalid messageId format: ${this.messageId}`);
    }

    await adapter.editMessageCaption(chatId, parseInt(msgId, 10), caption);

    return {
      platform: this.platform,
      messageId: this.messageId,
      chatId: this.chatId,
      timestamp: Date.now(),
    };
  }

  /**
   * Send a dice with optional emoji
   * Supported emojis: 🎲, 🎯, 🏀, ⚽, 🎳, 🎰
   */
  async sendDice(emoji?: string): Promise<SendResult> {
    const adapter = this.getAdapter() as TelegramAdapter;
    if (!adapter.sendDice) {
      throw new Error("Adapter does not support sendDice");
    }

    // Valid dice emojis
    const validEmojis = ["🎲", "🎯", "🏀", "⚽", "🎳", "🎰"];
    const diceEmoji = emoji && validEmojis.includes(emoji) ? emoji : "🎲";

    const result = await adapter.sendDice(this.chatId, { emoji: diceEmoji });

    return {
      platform: this.platform,
      messageId: `${this.chatId}:${result.message_id}`,
      chatId: this.chatId,
      timestamp: result.date * 1000,
    };
  }
}

/**
 * Create a Telegram context
 */
export function createTelegramContext(adapter: FullAdapter, message: Message): BaseContext & TelegramContextExtension {
  return new TelegramContextImpl(adapter, message);
}

/**
 * Type guard to check if context is a Telegram context
 */
export function isTelegramContext(context: BaseContext): context is BaseContext & TelegramContextExtension {
  return context.platform === "telegram";
}
