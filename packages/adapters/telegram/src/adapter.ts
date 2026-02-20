import type {
  FullAdapter,
  AdapterConfig,
  SendContent,
  SendOptions,
  SendResult,
  PollInput,
  PollResult,
  ChatAction,
  Capabilities,
  Message,
  MessageContent,
  Participant,
  ReplyReference,
  ThreadInfo,
  TargetType,
  UnifiedEmbed,
  ChatInfo,
} from "@omnichat/core";
import {
  BaseAdapter,
  LogLevel,
  AuthenticationError,
  ChatNotFoundError,
  NetworkError,
  APICallError,
} from "@omnichat/core";

/**
 * Type for the TelegramBot constructor
 */
type TelegramBotConstructor = new (...args: unknown[]) => unknown;

/**
 * Import function type - can be mocked in tests
 */
type ImportTelegramBotFn = () => Promise<TelegramBotConstructor>;

// Import function - can be mocked in tests
let importTelegramBot: ImportTelegramBotFn = async () => {
  const { default: TelegramBot } = await import("node-telegram-bot-api");
  return TelegramBot as TelegramBotConstructor;
};

/**
 * Global interface for test environment mocking
 */
interface TelegramTestGlobals {
  __setImportTelegramBot?: (fn: ImportTelegramBotFn) => void;
}

// Expose mock function only in test environment (not part of public API)
if (process.env.NODE_ENV === 'test' || process.env.VITEST === 'true') {
  const testGlobals = globalThis as typeof globalThis & TelegramTestGlobals;
  testGlobals.__setImportTelegramBot = (fn: ImportTelegramBotFn) => {
    importTelegramBot = fn;
  };
}

/**
 * 智能推断目标类型（从 ID 格式）
 * 直接使用 Telegram 原始 ID，无需转换
 */
function inferTargetType(id: string): TargetType | null {
  // @username 公开用户名/频道/群组
  if (id.startsWith('@')) {
    return 'channel';
  }

  // 纯数字 ID - 根据正负号判断
  try {
    const num = BigInt(id);
    // 正数 = 用户/私聊
    if (num > 0n) {
      return 'user';
    }
    // 负数 = 群组/频道
    return 'group';
  } catch {
    return null;
  }
}

/**
 * Telegram adapter configuration
 */
export interface TelegramConfig extends AdapterConfig {
  apiToken: string;
  webhookUrl?: string;
  polling?: boolean;
  // Performance optimization options
  enableCache?: boolean;  // Enable API response caching (default: false for backward compatibility)
  enableQueue?: boolean;  // Enable request queue (default: false for backward compatibility)
  queueConcurrency?: number;  // Max concurrent requests in queue (default: 5)
}

/**
 * Telegram adapter
 */
export class TelegramAdapter extends BaseAdapter implements FullAdapter {
  readonly platform = "telegram";

  private bot: any; // TelegramBot from node-telegram-bot-api
  private telegramConfig?: TelegramConfig;
  protected capabilities: Capabilities;
  // Cache for inferred target types to avoid repeated lookups
  private targetTypeCache = new Map<string, TargetType>();
  // Optional performance optimization features (lazy loaded)
  private cachedClient: any = null;  // CachedTelegramClient
  private requestQueue: any = null;  // RequestQueue

  // Bound event handlers for proper cleanup
  private boundMessageHandler?: (msg: any) => void;
  private boundCallbackHandler?: (query: any) => void;
  private boundPollingHandler?: () => void;
  private boundPollingErrorHandler?: (error: Error) => void;

  constructor(logLevel: LogLevel = LogLevel.INFO) {
    super(logLevel);
    this.capabilities = {
      base: { sendText: true, sendMedia: true, receive: true },
      conversation: { reply: true, edit: true, delete: true, threads: true, quote: true },
      interaction: { buttons: true, polls: true, reactions: true, stickers: true, effects: true },
      discovery: {
        history: false,
        search: false,
        pins: false,
        pinMessage: true,
        unpinMessage: true,
        memberInfo: true,
        memberCount: true,
        administrators: true,
        channelInfo: true,
      },
      management: {
        kick: true,
        ban: true,
        mute: true,
        timeout: true,
        unban: true,
        channelCreate: false,
        channelEdit: true,
        channelDelete: false,
        permissions: true,
        setChatTitle: true,
        setChatDescription: true,
      },
      advanced: {
        inline: true,
        deepLinks: true,
        createInvite: true,
        getInvites: true,
        revokeInvite: true,
        miniApps: false,
        topics: true,
        batch: false,
        payments: false,
        games: true,
        videoChat: false,
        stories: false,
        customEmoji: true,
        webhooks: true,
        menuButton: true,
      },
    };
  }

  /**
   * Get the bot client (with optional caching wrapper)
   */
  private getBot(): any {
    return this.cachedClient || this.bot;
  }

  /**
   * Platform-specific initialization logic
   */
  protected override async onInit(config: AdapterConfig): Promise<void> {
    this.telegramConfig = config as TelegramConfig;

    // Use BaseAdapter's requireConfigKey for validation
    this.requireConfigKey(config, 'apiToken', 'Telegram API token is required');

    try {
      // Import using the import function (can be mocked in tests)
      const TelegramBot = await importTelegramBot();

      this.bot = new TelegramBot(this.telegramConfig.apiToken, {
        polling: this.telegramConfig.polling !== false,
      });

      // Initialize optional performance features
      if (this.telegramConfig.enableCache) {
        const { CachedTelegramClient } = await import('./client/cached-client.js');
        this.cachedClient = new CachedTelegramClient(this.bot);
      }

      if (this.telegramConfig.enableQueue) {
        const { createQueue } = await import('@omnichat/core');
        this.requestQueue = createQueue(
          this.telegramConfig.queueConcurrency || 5,
          30  // Telegram rate limit: 30 requests per second
        );
      }

      if (this.telegramConfig.webhookUrl) {
        await this.bot.setWebHook(this.telegramConfig.webhookUrl);
      }

      // Create bound handlers for proper cleanup
      this.boundMessageHandler = (msg: any) => this.handleTelegramMessage(msg);
      this.boundCallbackHandler = (query: any) => this.handleCallbackQuery(query);
      this.boundPollingHandler = () => {
        this.logger.info("📨 Telegram polling started");
      };
      this.boundPollingErrorHandler = (error: Error) => {
        this.logger.error("Telegram polling error:", error);
      };

      // Register message handlers with bound references
      this.bot.on("message", this.boundMessageHandler);
      this.bot.on("callback_query", this.boundCallbackHandler);

      // Handle polling events
      this.bot.on("polling", this.boundPollingHandler);
      this.bot.on("polling_error", this.boundPollingErrorHandler);

      this.logger.info("✅ Telegram bot initialized with polling:", this.telegramConfig.polling !== false);
    } catch (error: unknown) {
      // Type guard for Node.js error with code property
      const isNodeError = (err: unknown): err is { code: string } => {
        return typeof err === 'object' && err !== null && 'code' in err;
      };

      if (isNodeError(error) && error.code === "MODULE_NOT_FOUND") {
        this.logger.warn("node-telegram-bot-api not installed. Install with: npm install node-telegram-bot-api");
        this.logger.warn("Creating mock adapter for development...");
        this.bot = null;
      } else {
        throw error;
      }
    }
  }

  async send(target: string, content: SendContent, options?: SendOptions): Promise<SendResult> {
    if (!this.bot) {
      throw new Error("Telegram bot not initialized. Install node-telegram-bot-api.");
    }

    if (!target) {
      throw new Error("Target (chat ID) is required");
    }

    if (!content.text && !content.mediaUrl && !content.stickerId && !content.buttons && !content.poll) {
      throw new Error("Either text, mediaUrl, stickerId, buttons, or poll is required");
    }

    // 直接使用原始 Telegram ID
    const opts: any = {
      parse_mode: options?.parseMode === "markdown" ? "Markdown" : options?.parseMode === "html" ? "HTML" : undefined,
    };

    // Handle reply to message
    if (options?.replyToMessageId) {
      // Handle compound messageId format (chatId:messageId) or plain messageId
      const messageId = options.replyToMessageId.includes(":")
        ? options.replyToMessageId.split(":")[1]
        : options.replyToMessageId;
      opts.reply_to_message_id = parseInt(messageId, 10);
    }

    // Handle thread (for forum topics)
    if (options?.threadId) {
      opts.message_thread_id = typeof options.threadId === "string" ? parseInt(options.threadId, 10) : options.threadId;
    }

    // Silent sending
    if (options?.silent) {
      opts.disable_notification = true;
    }

    let result: any;

    try {
      // Send poll
      if (content.poll) {
        const pollOptions = {
          question: content.poll.question,
          options: content.poll.options.map((opt) => ({ text: opt })),
          is_anonymous: !content.poll.multi,
          allows_multiple_answers: content.poll.multi || false,
        };

        result = await this.bot.sendPoll(target, pollOptions.question, pollOptions.options, {
          is_anonymous: pollOptions.is_anonymous,
          allows_multiple_answers: pollOptions.allows_multiple_answers,
          ...opts,
        });

        return {
          platform: this.platform,
          messageId: `${target}:${result.message_id}`,
          chatId: target,
          timestamp: result.date * 1000,
        };
      }

      // Send buttons
      if (content.buttons && content.buttons.length > 0) {
        opts.reply_markup = {
          inline_keyboard: content.buttons.map((row) =>
            row.map((btn) => ({
              text: btn.text,
              callback_data: btn.data,
            }))
          ),
        };
      }

      // Send sticker
      if (content.stickerId) {
        result = await this.bot.sendSticker(target, content.stickerId, opts);
      }
      // Send media
      else if (content.mediaUrl) {
        // Determine media type and use appropriate method
        const mediaType = content.mediaType || "image";

        if (mediaType === "video") {
          result = await this.bot.sendVideo(target, content.mediaUrl, {
            caption: content.text,
            ...opts,
          });
        } else if (mediaType === "audio") {
          result = await this.bot.sendAudio(target, content.mediaUrl, {
            caption: content.text,
            ...opts,
          });
        } else if (mediaType === "file") {
          result = await this.bot.sendDocument(target, content.mediaUrl, {
            caption: content.text,
            ...opts,
          });
        } else {
          // Default to photo for images
          result = await this.bot.sendPhoto(target, content.mediaUrl, {
            caption: content.text,
            ...opts,
          });
        }
      }
      // Send text
      else if (content.text) {
        result = await this.bot.sendMessage(target, content.text, opts);
      } else {
        throw new Error("Either text, mediaUrl, stickerId, buttons, or poll is required");
      }

      return {
        platform: this.platform,
        messageId: `${target}:${result.message_id}`,
        chatId: target,
        timestamp: result.date * 1000,
      };
    } catch (error: any) {
      // Handle specific error types
      if (error.response?.statusCode === 401 || error.message?.includes('401')) {
        throw new AuthenticationError("Invalid API token", { cause: error });
      }
      if (error.response?.statusCode === 404 || error.message?.includes('chat not found')) {
        throw new ChatNotFoundError(target);
      }
      if (error.code === 'ETIMEDOUT' || error.code === 'ECONNREFUSED') {
        throw new NetworkError(`Network error: ${error.message}`, { cause: error });
      }
      throw new APICallError(`API error: ${error.message}`, { cause: error });
    }
  }

  /**
   * Reply to a specific message
   * @param chatId - Chat/channel ID
   * @param messageId - Message ID to reply to (pure numeric ID)
   * @param content - Message content
   * @param options - Optional send options
   */
  async reply(chatId: string, messageId: string, content: SendContent, options?: SendOptions): Promise<SendResult> {
    return this.send(chatId, content, {
      ...options,
      replyToMessageId: messageId,
    });
  }

  /**
   * Edit a previously sent message
   * @param chatId - Chat/channel ID
   * @param messageId - Message ID (pure numeric ID)
   * @param newText - New text content
   * @param options - Optional send options
   */
  async edit(chatId: string, messageId: string, newText: string, options?: SendOptions): Promise<SendResult> {
    if (!this.bot) {
      throw new Error("Telegram bot not initialized");
    }

    if (!newText) {
      throw new Error("New text is required for editing");
    }

    const opts: Record<string, unknown> = {
      parse_mode: options?.parseMode === "markdown" ? "Markdown" : options?.parseMode === "html" ? "HTML" : undefined,
    };

    try {
      const result: unknown = await this.bot.editMessageText(chatId, parseInt(messageId, 10), newText, opts);
      const msgResult = result as { message_id?: number };
      return {
        platform: this.platform,
        messageId: `${chatId}:${msgResult.message_id ?? messageId}`,
        chatId: chatId,
        timestamp: Date.now(),
      };
    } catch (error: any) {
      if (error.response?.statusCode === 401 || error.message?.includes('401')) {
        throw new AuthenticationError("Invalid API token", { cause: error });
      }
      if (error.response?.statusCode === 404 || error.message?.includes('chat not found')) {
        throw new ChatNotFoundError(chatId);
      }
      if (error.code === 'ETIMEDOUT' || error.code === 'ECONNREFUSED') {
        throw new NetworkError(`Network error: ${error.message}`, { cause: error });
      }
      throw new APICallError(`API error: ${error.message}`, { cause: error });
    }
  }

  /**
   * Delete a message
   * @param chatId - Chat/channel ID
   * @param messageId - Message ID (pure numeric ID)
   */
  async delete(chatId: string, messageId: string): Promise<void> {
    if (!this.bot) {
      throw new Error("Telegram bot not initialized");
    }

    try {
      await this.bot.deleteMessage(chatId, parseInt(messageId, 10));
    } catch (error: any) {
      if (error.response?.statusCode === 401 || error.message?.includes('401')) {
        throw new AuthenticationError("Invalid API token", { cause: error });
      }
      if (error.response?.statusCode === 404 || error.message?.includes('chat not found')) {
        throw new ChatNotFoundError(chatId);
      }
      if (error.code === 'ETIMEDOUT' || error.code === 'ECONNREFUSED') {
        throw new NetworkError(`Network error: ${error.message}`, { cause: error });
      }
      throw new APICallError(`API error: ${error.message}`, { cause: error });
    }
  }

  async sendButtons(
    target: string,
    text: string,
    buttons: Array<Array<{ text: string; data: string }>>,
    options?: SendOptions,
  ): Promise<SendResult> {
    return this.send(target, { text, buttons }, options);
  }

  async sendPoll(target: string, poll: PollInput, options?: SendOptions): Promise<PollResult> {
    if (!this.bot) {
      throw new Error("Telegram bot not initialized");
    }

    if (!poll.question || !poll.options || poll.options.length < 2) {
      throw new Error("Poll must have a question and at least 2 options");
    }

    if (poll.options.length > 10) {
      throw new Error("Telegram polls can have at most 10 options");
    }

    const pollOptions = {
      question: poll.question,
      options: poll.options.map((opt) => ({ text: opt })),
      is_anonymous: !poll.multi,
      allows_multiple_answers: poll.multi || false,
    };

    try {
      const result = await this.bot.sendPoll(target, pollOptions.question, pollOptions.options, {
        is_anonymous: pollOptions.is_anonymous,
        allows_multiple_answers: pollOptions.allows_multiple_answers,
      });

      return {
        pollId: result.poll.id,
        messageId: `${target}:${result.message_id}`,
        channel: target,
      };
    } catch (error: any) {
      if (error.response?.statusCode === 401 || error.message?.includes('401')) {
        throw new AuthenticationError("Invalid API token", { cause: error });
      }
      if (error.response?.statusCode === 404 || error.message?.includes('chat not found')) {
        throw new ChatNotFoundError(target);
      }
      if (error.code === 'ETIMEDOUT' || error.code === 'ECONNREFUSED') {
        throw new NetworkError(`Network error: ${error.message}`, { cause: error });
      }
      throw new APICallError(`API error: ${error.message}`, { cause: error });
    }
  }

  /**
   * Answer a callback query (remove loading state from button)
   * @param callbackQueryId - The ID of the callback query to answer
   * @param options - Optional parameters (text, showAlert)
   */
  async answerCallbackQuery(
    callbackQueryId: string,
    options?: { text?: string; showAlert?: boolean }
  ): Promise<void> {
    if (!this.bot) {
      throw new Error("Telegram bot not initialized");
    }

    try {
      await this.bot.answerCallbackQuery(callbackQueryId, {
        text: options?.text,
        show_alert: options?.showAlert || false,
      });
    } catch (error) {
      this.logger.error(`Failed to answer callback query ${callbackQueryId}:`, error);
      throw error;
    }
  }

  /**
   * Add a reaction to a message
   * @param chatId - Chat/channel ID
   * @param messageId - Message ID (pure numeric ID)
   * @param emoji - Reaction emoji
   */
  async addReaction(chatId: string, messageId: string, emoji: string): Promise<void> {
    if (!this.bot) {
      throw new Error("Telegram bot not initialized");
    }

    try {
      await this.bot.setMessageReaction(chatId, parseInt(messageId, 10), [
        { type: "emoji", emoji },
      ]);
    } catch (error: unknown) {
      // If setMessageReaction is not available (older bot API version), log warning
      const err = error as { response?: { statusCode?: number } };
      if (err.response?.statusCode !== 400) {
        this.logger.warn(`Failed to add reaction to message ${messageId}:`, error);
      }
    }
  }

  /**
   * Remove a reaction from a message
   * @param chatId - Chat/channel ID
   * @param messageId - Message ID (pure numeric ID)
   * @param _emoji - Reaction emoji (unused in Telegram, removes all reactions)
   */
  async removeReaction(chatId: string, messageId: string, _emoji: string): Promise<void> {
    if (!this.bot) {
      throw new Error("Telegram bot not initialized");
    }

    try {
      // Send empty reaction array to remove all reactions
      await this.bot.setMessageReaction(chatId, parseInt(messageId, 10), []);
    } catch (error: unknown) {
      // Silently fail - reaction removal might not be critical
      const err = error as { response?: { statusCode?: number } };
      if (err.response?.statusCode !== 400) {
        this.logger.warn(`Failed to remove reactions from message ${messageId}:`, error);
      }
    }
  }

  async sendSticker(target: string, stickerId: string, options?: SendOptions): Promise<SendResult> {
    if (!this.bot) {
      throw new Error("Telegram bot not initialized");
    }

    try {
      const result = await this.bot.sendSticker(target, stickerId);
      return {
        platform: this.platform,
        messageId: `${target}:${result.message_id}`,
        chatId: target,
        timestamp: result.date * 1000,
      };
    } catch (error) {
      this.logger.error(`Failed to send sticker to ${target}:`, error);
      throw error;
    }
  }

  /**
   * Send a unified embed message
   * Telegram doesn't have native embeds, so we format as HTML message
   */
  async sendEmbed(target: string, embed: UnifiedEmbed, options?: SendOptions): Promise<SendResult> {
    if (!this.bot) {
      throw new Error("Telegram bot not initialized");
    }

    try {
      // Convert UnifiedEmbed to Telegram HTML message
      const htmlParts: string[] = [];

      // Author
      if (embed.author) {
        if (embed.author.url) {
          htmlParts.push(`<a href="${embed.author.url}">${this.escapeHtml(embed.author.name)}</a>`);
        } else {
          htmlParts.push(`<b>${this.escapeHtml(embed.author.name)}</b>`);
        }
      }

      // Title
      if (embed.title) {
        if (embed.url) {
          htmlParts.push(`\n<a href="${embed.url}"><b>${this.escapeHtml(embed.title)}</b></a>`);
        } else {
          htmlParts.push(`\n<b>${this.escapeHtml(embed.title)}</b>`);
        }
      }

      // Description
      if (embed.description) {
        htmlParts.push(`\n${this.escapeHtml(embed.description)}`);
      }

      // Fields
      if (embed.fields && embed.fields.length > 0) {
        htmlParts.push("");
        for (const field of embed.fields) {
          htmlParts.push(`<b>${this.escapeHtml(field.name)}</b>`);
          htmlParts.push(`${this.escapeHtml(field.value)}`);
          htmlParts.push("");
        }
      }

      // Image (send as separate photo if provided)
      if (embed.image?.url) {
        // Remove trailing newline and send as photo with caption
        const caption = htmlParts.join("\n").trim();

        const result = await this.bot.sendPhoto(target, embed.image.url, {
          caption: caption || undefined,
          parse_mode: "HTML",
        });

        return {
          platform: this.platform,
          messageId: `${target}:${result.message_id}`,
          chatId: target,
          timestamp: result.date * 1000,
        };
      }

      // Thumbnail - append as inline image link (Telegram doesn't support inline images in text)
      // We'll just include it as a link if no main image

      // Footer
      if (embed.footer) {
        htmlParts.push(`\n<i>${this.escapeHtml(embed.footer.text)}</i>`);
      }

      // Timestamp
      if (embed.timestamp) {
        const date = typeof embed.timestamp === "string" ? new Date(embed.timestamp) : embed.timestamp;
        htmlParts.push(`<i>${date.toLocaleString()}</i>`);
      }

      const text = htmlParts.join("\n").trim();

      const result = await this.bot.sendMessage(target, {
        text,
        parse_mode: "HTML",
      });

      return {
        platform: this.platform,
        messageId: `${target}:${result.message_id}`,
        chatId: target,
        timestamp: result.date * 1000,
      };
    } catch (error) {
      this.logger.error(`Failed to send embed to ${target}:`, error);
      throw error;
    }
  }

  /**
   * Escape HTML special characters
   */
  private escapeHtml(text: string): string {
    return text
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
  }

  async sendWithEffect(target: string, text: string, effect: string, options?: SendOptions): Promise<SendResult> {
    if (!this.bot) {
      throw new Error("Telegram bot not initialized");
    }

    try {
      const result = await this.bot.sendMessage(target, {
        text: text,
        effect_id: effect,
      });

      return {
        platform: this.platform,
        messageId: `${target}:${result.message_id}`,
        chatId: target,
        timestamp: result.date * 1000,
      };
    } catch (error) {
      this.logger.error(`Failed to send message with effect to ${target}:`, error);
      throw error;
    }
  }

  /**
   * Register bot commands (unified API with Discord)
   * This sets the command menu shown when typing "/" in Telegram
   * @param commands - Array of commands with name and description
   */
  async registerCommands(commands: Array<{ name: string; description: string }>): Promise<void> {
    if (!this.bot) {
      throw new Error("Telegram bot not initialized");
    }

    try {
      const botCommands = commands.map((cmd) => ({
        command: cmd.name.replace(/^\//, ""), // Remove leading slash if present
        description: cmd.description,
      }));

      await this.bot.setMyCommands(botCommands);
      this.logger.info(`✅ Registered ${botCommands.length} Telegram commands`);
    } catch (error) {
      this.logger.error("Failed to register bot commands:", error);
      throw error;
    }
  }

  async sendChatAction(target: string, action: ChatAction): Promise<void> {
    if (!this.bot) {
      throw new Error("Telegram bot not initialized");
    }

    if (!target) {
      throw new Error("Target (chat ID) is required");
    }

    const actionMap: Record<string, string> = {
      typing: 'typing',
      upload_photo: 'upload_photo',
      record_video: 'record_video',
      upload_video: 'upload_video',
      record_voice: 'record_voice',
      upload_voice: 'upload_voice',
      upload_document: 'upload_document',
      choose_sticker: 'choose_sticker',
      find_location: 'find_location',
      record_video_note: 'record_video_note',
      upload_video_note: 'upload_video_note',
    };

    try {
      await this.bot.sendChatAction(target, actionMap[action] || action);
    } catch (error: any) {
      if (error.response?.statusCode === 401 || error.message?.includes('401')) {
        throw new AuthenticationError("Invalid API token", { cause: error });
      }
      if (error.response?.statusCode === 404 || error.message?.includes('chat not found')) {
        throw new ChatNotFoundError(target);
      }
      if (error.code === 'ETIMEDOUT' || error.code === 'ECONNREFUSED') {
        throw new NetworkError(`Network error: ${error.message}`, { cause: error });
      }
      throw new APICallError(`API error: ${error.message}`, { cause: error });
    }
  }

  /**
   * Send message with custom keyboard (ReplyKeyboardMarkup)
   */
  async sendWithKeyboard(
    target: string,
    text: string,
    options: {
      keyboard: Array<Array<{ text: string; callback_data?: string }>>;
      resize?: boolean;
      oneTime?: boolean;
      selective?: boolean;
    }
  ): Promise<SendResult> {
    if (!this.bot) {
      throw new Error("Telegram bot not initialized");
    }

    try {
      const result = await this.bot.sendMessage(target, text, {
        reply_markup: {
          keyboard: options.keyboard.map((row) =>
            row.map((btn) => ({ text: btn.text }))
          ),
          resize_keyboard: options.resize ?? true,
          one_time_keyboard: options.oneTime ?? false,
          selective: options.selective ?? false,
        },
      });

      return {
        platform: "telegram",
        messageId: `${result.chat.id}:${result.message_id}`,
        chatId: String(result.chat.id),
        timestamp: Date.now(),
      };
    } catch (error) {
      this.logger.error(`Failed to send keyboard to ${target}:`, error);
      throw error;
    }
  }

  /**
   * Hide custom keyboard
   */
  async hideKeyboard(target: string, text?: string): Promise<SendResult> {
    if (!this.bot) {
      throw new Error("Telegram bot not initialized");
    }

    try {
      const result = await this.bot.sendMessage(target, text || "键盘已隐藏", {
        reply_markup: {
          remove_keyboard: true,
          selective: false,
        },
      });

      return {
        platform: "telegram",
        messageId: `${result.chat.id}:${result.message_id}`,
        chatId: String(result.chat.id),
        timestamp: Date.now(),
      };
    } catch (error) {
      this.logger.error(`Failed to hide keyboard for ${target}:`, error);
      throw error;
    }
  }

  /**
   * Download a file by file ID (Unified FileAdapter interface)
   * @param fileId - Telegram file ID
   * @param options - Download options
   */
  async downloadFile(
    fileId: string,
    options?: import("@omnichat/core").DownloadOptions
  ): Promise<import("@omnichat/core").DownloadResult> {
    if (!this.bot) {
      throw new Error("Telegram bot not initialized");
    }

    try {
      this.logger.info(`📥 Getting file info for: ${fileId.substring(0, 20)}...`);

      // Get file info from Telegram
      const fileInfo = await this.bot.getFile(fileId);
      const fileLink = await this.bot.getFileLink(fileId);

      if (!fileLink) {
        throw new Error("Failed to get file link");
      }

      this.logger.info(`📥 File link: ${fileLink}`);

      // Build file info
      const info: import("@omnichat/core").FileInfo = {
        id: fileInfo.file_id,
        name: fileInfo.file_path?.split("/").pop(),
        mimeType: this.getMimeTypeFromPath(fileInfo.file_path),
        size: fileInfo.file_size,
        url: fileLink,
        expiresAt: Date.now() + 3600000, // Telegram file links expire in ~1 hour
      };

      // If path is provided, save to file
      if (options?.path) {
        const fs = await import("fs");
        const https = await import("https");
        const file = fs.createWriteStream(options.path);

        await new Promise<void>((resolve, reject) => {
          https.get(fileLink, (response: any) => {
            if (response.statusCode !== 200) {
              reject(new Error(`Failed to download file: ${response.statusCode}`));
              return;
            }
            response.pipe(file)
              .on("finish", () => resolve())
              .on("error", reject);
          });
        });

        return { info, localPath: options.path };
      }

      // Otherwise return buffer
      const https = await import("https");
      const buffer = await new Promise<Buffer>((resolve, reject) => {
        https.get(fileLink, (response: any) => {
          if (response.statusCode !== 200) {
            reject(new Error(`Failed to download file: ${response.statusCode}`));
            return;
          }

          const chunks: Buffer[] = [];
          response.on("data", (chunk: Buffer) => chunks.push(chunk));
          response.on("end", () => {
            const buf = Buffer.concat(chunks);
            this.logger.info(`📥 Downloaded ${buf.length} bytes`);
            resolve(buf);
          });
          response.on("error", reject);
        });
      });

      return { info, buffer };
    } catch (error) {
      this.logger.error(`Failed to download file ${fileId}:`, error);
      throw error;
    }
  }

  /**
   * Get file info without downloading (Unified FileAdapter interface)
   * @param fileId - Telegram file ID
   */
  async getFileInfo(fileId: string): Promise<import("@omnichat/core").FileInfo> {
    if (!this.bot) {
      throw new Error("Telegram bot not initialized");
    }

    try {
      const fileInfo = await this.bot.getFile(fileId);
      const fileLink = await this.bot.getFileLink(fileId);

      return {
        id: fileInfo.file_id,
        name: fileInfo.file_path?.split("/").pop(),
        mimeType: this.getMimeTypeFromPath(fileInfo.file_path),
        size: fileInfo.file_size,
        url: fileLink,
        expiresAt: Date.now() + 3600000,
      };
    } catch (error) {
      this.logger.error(`Failed to get file info for ${fileId}:`, error);
      throw error;
    }
  }

  /**
   * Get a temporary URL for a file (Unified FileAdapter interface)
   * @param fileId - Telegram file ID
   */
  async getFileUrl(fileId: string): Promise<string> {
    if (!this.bot) {
      throw new Error("Telegram bot not initialized");
    }

    try {
      return await this.bot.getFileLink(fileId);
    } catch (error) {
      this.logger.error(`Failed to get file URL for ${fileId}:`, error);
      throw error;
    }
  }

  /**
   * Upload a file and get file ID (Unified FileAdapter interface)
   * Note: Telegram doesn't have a separate "upload" API - files are sent directly to chats
   * This method sends the file to a target chat and returns the resulting file_id
   * @param target - Target chat ID
   * @param file - File buffer or path
   * @param options - Upload options
   */
  async uploadFile(
    target: string,
    file: Buffer | string,
    options?: import("@omnichat/core").UploadOptions
  ): Promise<import("@omnichat/core").UploadResult> {
    if (!this.bot) {
      throw new Error("Telegram bot not initialized");
    }

    try {
      let result: any;

      // Determine if file is buffer or path
      const isBuffer = Buffer.isBuffer(file);

      if (options?.mimeType?.startsWith("video/")) {
        result = await this.bot.sendVideo(target, isBuffer ? file : await this.readFile(file), {
          caption: options?.caption,
        });
      } else if (options?.mimeType?.startsWith("audio/")) {
        result = await this.bot.sendAudio(target, isBuffer ? file : await this.readFile(file), {
          caption: options?.caption,
        });
      } else {
        // Default to document for other types
        result = await this.bot.sendDocument(target, isBuffer ? file : await this.readFile(file), {
          caption: options?.caption,
        });
      }

      // Extract file_id from the result
      const uploadedFile = result.document || result.video || result.audio || result.photo?.[0];

      return {
        id: uploadedFile.file_id,
        name: options?.name || uploadedFile.file_name || "uploaded_file",
        size: uploadedFile.file_size || 0,
      };
    } catch (error) {
      this.logger.error(`Failed to upload file to ${target}:`, error);
      throw error;
    }
  }

  /**
   * Helper: Read file from path
   */
  private async readFile(filePath: string): Promise<Buffer> {
    const fs = await import("fs");
    return fs.promises.readFile(filePath);
  }

  /**
   * Helper: Get MIME type from file path
   */
  private getMimeTypeFromPath(filePath?: string): string | undefined {
    if (!filePath) return undefined;

    const ext = filePath.split(".").pop()?.toLowerCase();
    const mimeTypes: Record<string, string> = {
      jpg: "image/jpeg",
      jpeg: "image/jpeg",
      png: "image/png",
      gif: "image/gif",
      webp: "image/webp",
      mp4: "video/mp4",
      mov: "video/quicktime",
      mp3: "audio/mpeg",
      ogg: "audio/ogg",
      pdf: "application/pdf",
      doc: "application/msword",
      docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      zip: "application/zip",
    };

    return mimeTypes[ext || ""];
  }

  /**
   * Download media file as buffer
   * @param fileId - Telegram file ID
   * @returns Promise resolving to file buffer
   */
  async downloadFileAsBuffer(fileId: string): Promise<Buffer> {
    if (!this.bot) {
      throw new Error("Telegram bot not initialized");
    }

    try {
      this.logger.info(`📥 Getting file info for: ${fileId.substring(0, 20)}...`);

      const fileLink = await this.bot.getFileLink(fileId);

      if (!fileLink) {
        throw new Error("Failed to get file link");
      }

      this.logger.info(`📥 File link: ${fileLink}`);

      const https = await import("https");

      return new Promise((resolve, reject) => {
        https.get(fileLink, (response: any) => {
          if (response.statusCode !== 200) {
            reject(new Error(`Failed to download file: ${response.statusCode}`));
            return;
          }

          const chunks: Buffer[] = [];
          response.on("data", (chunk: Buffer) => chunks.push(chunk));
          response.on("end", () => {
            const buffer = Buffer.concat(chunks);
            this.logger.info(`📥 Downloaded ${buffer.length} bytes`);
            resolve(buffer);
          });
          response.on("error", reject);
        });
      });
    } catch (error) {
      this.logger.error(`Failed to download file ${fileId}:`, error);
      throw error;
    }
  }

  async forwardMessage(to: string, fromChatId: string, options?: SendOptions): Promise<SendResult> {
    if (!this.bot) {
      throw new Error("Telegram bot not initialized");
    }

    // Parse fromChatId which should be in format "chatId:messageId"
    const parts = fromChatId.split(":");
    if (parts.length !== 2) {
      throw new Error(`Invalid messageId format: ${fromChatId}. Expected format: chatId:messageId`);
    }

    const [fromChat, messageId] = parts;

    try {
      // forwardMessage(chatId, fromChatId, messageId)
      const result = await this.bot.forwardMessage(to, fromChat, parseInt(messageId, 10));

      return {
        platform: this.platform,
        messageId: `${to}:${result.message_id}`,
        chatId: to,
        timestamp: result.date * 1000,
      };
    } catch (error) {
      this.logger.error(`Failed to forward message from ${fromChat} to ${to}:`, error);
      throw error;
    }
  }

  /**
   * Get pinned messages from a chat
   * @param chatId - Chat ID or username
   * @returns Promise resolving to array of pinned messages
   */
  async getPins(chatId: string): Promise<Message[]> {
    if (!this.bot) {
      throw new Error("Telegram bot not initialized");
    }

    try {
      const chat = await this.bot.getChat(chatId);
      return chat.pinned_message ? [this.mapMessage(chat.pinned_message, chatId)] : [];
    } catch (error: any) {
      if (error.response?.statusCode === 404 || error.message?.includes('chat not found')) {
        throw new ChatNotFoundError(chatId);
      }
      throw new APICallError(`Failed to get pins: ${error.message}`, { cause: error });
    }
  }

  /**
   * Helper method to map Telegram message to unified Message format
   */
  private mapMessage(msg: any, chatId: string): Message {
    const from: Participant = {
      id: msg.from?.id?.toString() || chatId,
      name: msg.from?.first_name || msg.from?.username || 'Unknown',
      username: msg.from?.username,
    };

    const to: Participant = {
      id: chatId,
      name: msg.chat?.title || chatId,
    };

    const content: MessageContent = {
      text: msg.text || msg.caption,
    };

    return {
      platform: this.platform,
      type: msg.sticker ? "sticker" : msg.photo || msg.video || msg.document ? "media" : "text",
      from,
      to,
      content,
      messageId: `${chatId}:${msg.message_id}`,
      timestamp: msg.date * 1000,
      raw: msg,
    };
  }

  /**
   * Get unified chat information
   * @param chatId - Chat ID or username (e.g., @channelusername)
   */
  async getChatInfo(chatId: string): Promise<ChatInfo> {
    if (!this.bot) {
      throw new Error("Telegram bot not initialized");
    }

    try {
      const chatInfo = await this.bot.getChat(chatId);

      // Determine chat type
      let type: ChatInfo["type"];
      switch (chatInfo.type) {
        case "private":
          type = "private";
          break;
        case "group":
          type = "group";
          break;
        case "supergroup":
          type = "supergroup";
          break;
        case "channel":
          type = "channel";
          break;
        default:
          type = "group";
      }

      // Try to get member count (only works for groups/channels)
      let memberCount: number | undefined;
      if (type !== "private") {
        try {
          memberCount = await this.bot.getChatMemberCount(chatId);
        } catch {
          // Ignore if we can't get member count
        }
      }

      return {
        id: chatInfo.id.toString(),
        title: chatInfo.title || chatInfo.username || chatInfo.first_name,
        username: chatInfo.username,
        type,
        description: chatInfo.description,
        memberCount,
        // Telegram doesn't provide avatar URL directly for chats
        avatar: undefined,
        raw: chatInfo,
      };
    } catch (error) {
      this.logger.error(`Failed to get chat info for ${chatId}:`, error);
      throw error;
    }
  }

  /**
   * Get chat member count
   * @param chatId - Chat ID or username
   * @returns Promise resolving to member count
   */
  async getChatMemberCount(chatId: string): Promise<number> {
    if (!this.bot) {
      throw new Error("Telegram bot not initialized");
    }

    try {
      const count = await this.bot.getChatMemberCount(chatId);
      return count;
    } catch (error) {
      this.logger.error(`Failed to get chat member count for ${chatId}:`, error);
      throw error;
    }
  }

  /**
   * Get information about a chat member
   * @param chatId - Chat ID or username
   * @param userId - User ID
   * @returns Promise resolving to member information
   */
  async getChatMember(chatId: string, userId: string): Promise<{
    id: string;
    name: string;
    username?: string;
    avatar?: string;
    roles?: string[];
  }> {
    if (!this.bot) {
      throw new Error("Telegram bot not initialized");
    }

    try {
      const memberInfo = await this.bot.getChatMember(chatId, parseInt(userId, 10));
      const user = memberInfo.user;

      // Extract roles from status
      const roles: string[] = [];
      if (memberInfo.status === "creator") {
        roles.push("owner");
      } else if (memberInfo.status === "administrator") {
        roles.push("administrator");
      } else if (memberInfo.status === "restricted") {
        roles.push("restricted");
      } else if (memberInfo.status === "left" || memberInfo.status === "kicked") {
        roles.push(memberInfo.status);
      }

      return {
        id: user.id.toString(),
        name: `${user.first_name || ""}${user.last_name ? ` ${user.last_name}` : ""}`.trim() || user.username || userId,
        username: user.username,
        avatar: user.photo?.small_file_id || undefined,
        roles,
      };
    } catch (error) {
      this.logger.error(`Failed to get chat member ${userId} from ${chatId}:`, error);
      throw error;
    }
  }

  /**
   * Get chat administrators
   * @param chatId - Chat ID or username
   * @returns Promise resolving to array of administrators
   */
  async getChatAdministrators(chatId: string): Promise<Array<{
    id: string;
    name: string;
    username?: string;
    roles?: string[];
  }>> {
    if (!this.bot) {
      throw new Error("Telegram bot not initialized");
    }

    try {
      const administrators = await this.bot.getChatAdministrators(chatId);

      return administrators.map((admin: any) => {
        const user = admin.user;
        const roles: string[] = [];

        if (admin.status === "creator") {
          roles.push("owner");
        } else if (admin.status === "administrator") {
          roles.push("administrator");

          // Add specific admin rights as roles
          if (admin.can_manage_chat) roles.push("can_manage_chat");
          if (admin.can_delete_messages) roles.push("can_delete_messages");
          if (admin.can_manage_video_chats) roles.push("can_manage_video_chats");
          if (admin.can_restrict_members) roles.push("can_restrict_members");
          if (admin.can_promote_members) roles.push("can_promote_members");
          if (admin.can_change_info) roles.push("can_change_info");
          if (admin.can_invite_users) roles.push("can_invite_users");
          if (admin.can_post_stories) roles.push("can_post_stories");
          if (admin.can_edit_stories) roles.push("can_edit_stories");
          if (admin.can_delete_stories) roles.push("can_delete_stories");
          if (admin.can_post_messages) roles.push("can_post_messages");
          if (admin.can_edit_messages) roles.push("can_edit_messages");
          if (admin.can_pin_messages) roles.push("can_pin_messages");
          if (admin.can_manage_topics) roles.push("can_manage_topics");
          if (admin.can_manage_direct_messages) roles.push("can_manage_direct_messages");
        }

        return {
          id: user.id.toString(),
          name: `${user.first_name || ""}${user.last_name ? ` ${user.last_name}` : ""}`.trim() || user.username,
          username: user.username,
          roles,
        };
      });
    } catch (error) {
      this.logger.error(`Failed to get chat administrators for ${chatId}:`, error);
      throw error;
    }
  }

  /**
   * Pin a message in the chat
   * @param messageId - Message ID in format "chatId:messageId"
   * @param options - Optional parameters
   */
  async pinChatMessage(messageId: string, options?: { disableNotification?: boolean }): Promise<void> {
    if (!this.bot) {
      throw new Error("Telegram bot not initialized");
    }

    const parts = messageId.split(":");
    if (parts.length !== 2) {
      throw new Error(`Invalid messageId format: ${messageId}. Expected format: chatId:messageId`);
    }

    const [chatId, msgId] = parts;

    try {
      await this.bot.pinChatMessage(chatId, parseInt(msgId, 10), {
        disable_notification: options?.disableNotification,
      });
    } catch (error) {
      this.logger.error(`Failed to pin message ${msgId}:`, error);
      throw error;
    }
  }

  /**
   * Unpin a message in the chat
   * @param messageId - Message ID in format "chatId:messageId"
   */
  async unpinChatMessage(messageId: string): Promise<void> {
    if (!this.bot) {
      throw new Error("Telegram bot not initialized");
    }

    const parts = messageId.split(":");
    if (parts.length !== 2) {
      throw new Error(`Invalid messageId format: ${messageId}. Expected format: chatId:messageId`);
    }

    const [chatId, msgId] = parts;

    try {
      await this.bot.unpinChatMessage(chatId, parseInt(msgId, 10));
    } catch (error) {
      this.logger.error(`Failed to unpin message ${msgId}:`, error);
      throw error;
    }
  }

  /**
   * Unpin all messages in the chat
   * @param chatId - Chat ID or username
   */
  async unpinAllChatMessages(chatId: string): Promise<void> {
    if (!this.bot) {
      throw new Error("Telegram bot not initialized");
    }

    try {
      await this.bot.unpinAllChatMessages(chatId);
    } catch (error) {
      this.logger.error(`Failed to unpin all messages in ${chatId}:`, error);
      throw error;
    }
  }

  /**
   * Set chat permissions
   * @param chatId - Chat ID or username
   * @param permissions - Permission object
   */
  async setChatPermissions(
    chatId: string,
    permissions: {
      canSendMessages?: boolean;
      canSendAudios?: boolean;
      canSendDocuments?: boolean;
      canSendPhotos?: boolean;
      canSendVideos?: boolean;
      canSendVideoNotes?: boolean;
      canSendVoiceNotes?: boolean;
      canSendPolls?: boolean;
      canSendOtherMessages?: boolean;
      canAddWebPagePreviews?: boolean;
      canChangeInfo?: boolean;
      canInviteUsers?: boolean;
      canPinMessages?: boolean;
      canManageTopics?: boolean;
    }
  ): Promise<void> {
    if (!this.bot) {
      throw new Error("Telegram bot not initialized");
    }

    try {
      const telegramPermissions: any = {};

      if (permissions.canSendMessages !== undefined) telegramPermissions.can_send_messages = permissions.canSendMessages;
      if (permissions.canSendAudios !== undefined) telegramPermissions.can_send_audios = permissions.canSendAudios;
      if (permissions.canSendDocuments !== undefined) telegramPermissions.can_send_documents = permissions.canSendDocuments;
      if (permissions.canSendPhotos !== undefined) telegramPermissions.can_send_photos = permissions.canSendPhotos;
      if (permissions.canSendVideos !== undefined) telegramPermissions.can_send_videos = permissions.canSendVideos;
      if (permissions.canSendVideoNotes !== undefined) telegramPermissions.can_send_video_notes = permissions.canSendVideoNotes;
      if (permissions.canSendVoiceNotes !== undefined) telegramPermissions.can_send_voice_notes = permissions.canSendVoiceNotes;
      if (permissions.canSendPolls !== undefined) telegramPermissions.can_send_polls = permissions.canSendPolls;
      if (permissions.canSendOtherMessages !== undefined) telegramPermissions.can_send_other_messages = permissions.canSendOtherMessages;
      if (permissions.canAddWebPagePreviews !== undefined) telegramPermissions.can_add_web_page_previews = permissions.canAddWebPagePreviews;
      if (permissions.canChangeInfo !== undefined) telegramPermissions.can_change_info = permissions.canChangeInfo;
      if (permissions.canInviteUsers !== undefined) telegramPermissions.can_invite_users = permissions.canInviteUsers;
      if (permissions.canPinMessages !== undefined) telegramPermissions.can_pin_messages = permissions.canPinMessages;
      if (permissions.canManageTopics !== undefined) telegramPermissions.can_manage_topics = permissions.canManageTopics;

      await this.bot.setChatPermissions(chatId, telegramPermissions);
    } catch (error) {
      this.logger.error(`Failed to set chat permissions for ${chatId}:`, error);
      throw error;
    }
  }

  /**
   * Ban a chat member
   * @param chatId - Chat ID or username
   * @param userId - User ID to ban
   * @param options - Optional parameters
   */
  async banChatMember(
    chatId: string,
    userId: string,
    options?: {
      untilDate?: number; // Unix timestamp, 0 for permanent
      revokeMessages?: boolean; // Delete all messages from the user
    }
  ): Promise<void> {
    if (!this.bot) {
      throw new Error("Telegram bot not initialized");
    }

    try {
      await this.bot.banChatMember(chatId, parseInt(userId, 10), {
        until_date: options?.untilDate,
        revoke_messages: options?.revokeMessages,
      });
    } catch (error) {
      this.logger.error(`Failed to ban user ${userId} from ${chatId}:`, error);
      throw error;
    }
  }

  /**
   * Unban a chat member
   * @param chatId - Chat ID or username
   * @param userId - User ID to unban
   * @param onlyIfBanned - Only do nothing if the user is not banned
   */
  async unbanChatMember(chatId: string, userId: string, onlyIfBanned?: boolean): Promise<void> {
    if (!this.bot) {
      throw new Error("Telegram bot not initialized");
    }

    try {
      await this.bot.unbanChatMember(chatId, parseInt(userId, 10), {
        only_if_banned: onlyIfBanned,
      });
    } catch (error) {
      this.logger.error(`Failed to unban user ${userId} from ${chatId}:`, error);
      throw error;
    }
  }

  /**
   * Restrict a chat member
   * @param chatId - Chat ID or username
   * @param userId - User ID to restrict
   * @param permissions - Permission object
   * @param options - Optional parameters
   */
  async restrictChatMember(
    chatId: string,
    userId: string,
    permissions: {
      canSendMessages?: boolean;
      canSendAudios?: boolean;
      canSendDocuments?: boolean;
      canSendPhotos?: boolean;
      canSendVideos?: boolean;
      canSendVideoNotes?: boolean;
      canSendVoiceNotes?: boolean;
      canSendPolls?: boolean;
      canSendOtherMessages?: boolean;
      canAddWebPagePreviews?: boolean;
      canChangeInfo?: boolean;
      canInviteUsers?: boolean;
      canPinMessages?: boolean;
      canManageTopics?: boolean;
    },
    options?: {
      untilDate?: number; // Unix timestamp, 0 for permanent
      useIndependentChatPermissions?: boolean;
    }
  ): Promise<void> {
    if (!this.bot) {
      throw new Error("Telegram bot not initialized");
    }

    try {
      const telegramPermissions: any = {};

      if (permissions.canSendMessages !== undefined) telegramPermissions.can_send_messages = permissions.canSendMessages;
      if (permissions.canSendAudios !== undefined) telegramPermissions.can_send_audios = permissions.canSendAudios;
      if (permissions.canSendDocuments !== undefined) telegramPermissions.can_send_documents = permissions.canSendDocuments;
      if (permissions.canSendPhotos !== undefined) telegramPermissions.can_send_photos = permissions.canSendPhotos;
      if (permissions.canSendVideos !== undefined) telegramPermissions.can_send_videos = permissions.canSendVideos;
      if (permissions.canSendVideoNotes !== undefined) telegramPermissions.can_send_video_notes = permissions.canSendVideoNotes;
      if (permissions.canSendVoiceNotes !== undefined) telegramPermissions.can_send_voice_notes = permissions.canSendVoiceNotes;
      if (permissions.canSendPolls !== undefined) telegramPermissions.can_send_polls = permissions.canSendPolls;
      if (permissions.canSendOtherMessages !== undefined) telegramPermissions.can_send_other_messages = permissions.canSendOtherMessages;
      if (permissions.canAddWebPagePreviews !== undefined) telegramPermissions.can_add_web_page_previews = permissions.canAddWebPagePreviews;
      if (permissions.canChangeInfo !== undefined) telegramPermissions.can_change_info = permissions.canChangeInfo;
      if (permissions.canInviteUsers !== undefined) telegramPermissions.can_invite_users = permissions.canInviteUsers;
      if (permissions.canPinMessages !== undefined) telegramPermissions.can_pin_messages = permissions.canPinMessages;
      if (permissions.canManageTopics !== undefined) telegramPermissions.can_manage_topics = permissions.canManageTopics;

      await this.bot.restrictChatMember(chatId, parseInt(userId, 10), telegramPermissions, {
        until_date: options?.untilDate,
        use_independent_chat_permissions: options?.useIndependentChatPermissions,
      });
    } catch (error) {
      this.logger.error(`Failed to restrict user ${userId} in ${chatId}:`, error);
      throw error;
    }
  }

  /**
   * Promote a chat member to administrator
   * @param chatId - Chat ID or username
   * @param userId - User ID to promote
   * @param rights - Administrator rights
   */
  async promoteChatMember(
    chatId: string,
    userId: string,
    rights?: {
      isAnonymous?: boolean;
      canManageChat?: boolean;
      canDeleteMessages?: boolean;
      canManageVideoChats?: boolean;
      canRestrictMembers?: boolean;
      canPromoteMembers?: boolean;
      canChangeInfo?: boolean;
      canInviteUsers?: boolean;
      canPostStories?: boolean;
      canEditStories?: boolean;
      canDeleteStories?: boolean;
      canPostMessages?: boolean;
      canEditMessages?: boolean;
      canPinMessages?: boolean;
      canManageTopics?: boolean;
      canManageDirectMessages?: boolean;
      customTitle?: string;
    }
  ): Promise<void> {
    if (!this.bot) {
      throw new Error("Telegram bot not initialized");
    }

    try {
      const telegramRights: any = {};

      if (rights?.isAnonymous !== undefined) telegramRights.is_anonymous = rights.isAnonymous;
      if (rights?.canManageChat !== undefined) telegramRights.can_manage_chat = rights.canManageChat;
      if (rights?.canDeleteMessages !== undefined) telegramRights.can_delete_messages = rights.canDeleteMessages;
      if (rights?.canManageVideoChats !== undefined) telegramRights.can_manage_video_chats = rights.canManageVideoChats;
      if (rights?.canRestrictMembers !== undefined) telegramRights.can_restrict_members = rights.canRestrictMembers;
      if (rights?.canPromoteMembers !== undefined) telegramRights.can_promote_members = rights.canPromoteMembers;
      if (rights?.canChangeInfo !== undefined) telegramRights.can_change_info = rights.canChangeInfo;
      if (rights?.canInviteUsers !== undefined) telegramRights.can_invite_users = rights.canInviteUsers;
      if (rights?.canPostStories !== undefined) telegramRights.can_post_stories = rights.canPostStories;
      if (rights?.canEditStories !== undefined) telegramRights.can_edit_stories = rights.canEditStories;
      if (rights?.canDeleteStories !== undefined) telegramRights.can_delete_stories = rights.canDeleteStories;
      if (rights?.canPostMessages !== undefined) telegramRights.can_post_messages = rights.canPostMessages;
      if (rights?.canEditMessages !== undefined) telegramRights.can_edit_messages = rights.canEditMessages;
      if (rights?.canPinMessages !== undefined) telegramRights.can_pin_messages = rights.canPinMessages;
      if (rights?.canManageTopics !== undefined) telegramRights.can_manage_topics = rights.canManageTopics;
      if (rights?.canManageDirectMessages !== undefined) telegramRights.can_manage_direct_messages = rights.canManageDirectMessages;
      if (rights?.customTitle !== undefined) telegramRights.custom_title = rights.customTitle;

      await this.bot.promoteChatMember(chatId, parseInt(userId, 10), telegramRights);
    } catch (error) {
      this.logger.error(`Failed to promote user ${userId} in ${chatId}:`, error);
      throw error;
    }
  }

  /**
   * Set chat title
   * @param chatId - Chat ID or username
   * @param title - New chat title (1-128 characters)
   */
  async setChatTitle(chatId: string, title: string): Promise<void> {
    if (!this.bot) {
      throw new Error("Telegram bot not initialized");
    }

    if (!title || title.length < 1 || title.length > 128) {
      throw new Error("Title must be between 1 and 128 characters");
    }

    try {
      await this.bot.setChatTitle(chatId, title);
    } catch (error) {
      this.logger.error(`Failed to set chat title for ${chatId}:`, error);
      throw error;
    }
  }

  /**
   * Set chat description
   * @param chatId - Chat ID or username
   * @param description - New chat description (0-255 characters)
   */
  async setChatDescription(chatId: string, description?: string): Promise<void> {
    if (!this.bot) {
      throw new Error("Telegram bot not initialized");
    }

    if (description && description.length > 255) {
      throw new Error("Description must not exceed 255 characters");
    }

    try {
      await this.bot.setChatDescription(chatId, description || "");
    } catch (error) {
      this.logger.error(`Failed to set chat description for ${chatId}:`, error);
      throw error;
    }
  }

  /**
   * Set chat photo
   * @param chatId - Chat ID or username
   * @param photo - Photo file path, Buffer, or file URL
   */
  async setChatPhoto(chatId: string, photo: string | Buffer): Promise<void> {
    if (!this.bot) {
      throw new Error("Telegram bot not initialized");
    }

    try {
      await this.bot.setChatPhoto(chatId, photo);
    } catch (error) {
      this.logger.error(`Failed to set chat photo for ${chatId}:`, error);
      throw error;
    }
  }

  /**
   * Delete chat photo
   * @param chatId - Chat ID or username
   */
  async deleteChatPhoto(chatId: string): Promise<void> {
    if (!this.bot) {
      throw new Error("Telegram bot not initialized");
    }

    try {
      await this.bot.deleteChatPhoto(chatId);
    } catch (error) {
      this.logger.error(`Failed to delete chat photo for ${chatId}:`, error);
      throw error;
    }
  }

  /**
   * Export chat invite link
   * @param chatId - Chat ID or username
   * @returns Promise resolving to invite link
   */
  async exportChatInviteLink(chatId: string): Promise<string> {
    if (!this.bot) {
      throw new Error("Telegram bot not initialized");
    }

    try {
      const link = await this.bot.exportChatInviteLink(chatId);
      return link;
    } catch (error) {
      this.logger.error(`Failed to export invite link for ${chatId}:`, error);
      throw error;
    }
  }

  /**
   * Create chat invite link
   * @param chatId - Chat ID or username
   * @param options - Optional parameters
   * @returns Promise resolving to invite link info (snake_case from Telegram API)
   */
  async createChatInviteLink(
    chatId: string,
    options?: {
      name?: string;
      expireDate?: number;
      memberLimit?: number;
      createsJoinRequest?: boolean;
    }
  ): Promise<{
    invite_link: string;
    creator: any;
    creates_join_request: boolean;
    is_primary: boolean;
    name?: string;
    expire_date?: number;
    member_limit?: number;
  }> {
    if (!this.bot) {
      throw new Error("Telegram bot not initialized");
    }

    try {
      const linkOptions: any = {};
      if (options?.name !== undefined) linkOptions.name = options.name;
      if (options?.expireDate !== undefined) linkOptions.expire_date = options.expireDate;
      if (options?.memberLimit !== undefined) linkOptions.member_limit = options.memberLimit;
      if (options?.createsJoinRequest !== undefined) linkOptions.creates_join_request = options.createsJoinRequest;

      const linkInfo = await this.bot.createChatInviteLink(chatId, linkOptions);
      return linkInfo;
    } catch (error) {
      this.logger.error(`Failed to create invite link for ${chatId}:`, error);
      throw error;
    }
  }

  /**
   * Edit chat invite link
   * @param chatId - Chat ID or username
   * @param inviteLink - Invite link to edit
   * @param options - Optional parameters
   * @returns Promise resolving to edited invite link info (snake_case from Telegram API)
   */
  async editChatInviteLink(
    chatId: string,
    inviteLink: string,
    options?: {
      name?: string;
      expireDate?: number;
      memberLimit?: number;
      createsJoinRequest?: boolean;
    }
  ): Promise<{
    invite_link: string;
    creator: any;
    creates_join_request: boolean;
    is_primary: boolean;
    name?: string;
    expire_date?: number;
    member_limit?: number;
  }> {
    if (!this.bot) {
      throw new Error("Telegram bot not initialized");
    }

    try {
      const linkOptions: any = {};
      if (options?.name !== undefined) linkOptions.name = options.name;
      if (options?.expireDate !== undefined) linkOptions.expire_date = options.expireDate;
      if (options?.memberLimit !== undefined) linkOptions.member_limit = options.memberLimit;
      if (options?.createsJoinRequest !== undefined) linkOptions.creates_join_request = options.createsJoinRequest;

      const linkInfo = await this.bot.editChatInviteLink(chatId, inviteLink, linkOptions);
      return linkInfo;
    } catch (error) {
      this.logger.error(`Failed to edit invite link for ${chatId}:`, error);
      throw error;
    }
  }

  /**
   * Revoke chat invite link
   * @param chatId - Chat ID or username
   * @param inviteLink - Invite link to revoke
   * @returns Promise resolving to revoked invite link info (snake_case from Telegram API)
   */
  async revokeChatInviteLink(chatId: string, inviteLink: string): Promise<{
    invite_link: string;
    creator: any;
    creates_join_request: boolean;
    is_primary: boolean;
    is_revoked: true;
  }> {
    if (!this.bot) {
      throw new Error("Telegram bot not initialized");
    }

    try {
      const linkInfo = await this.bot.revokeChatInviteLink(chatId, inviteLink);
      return linkInfo;
    } catch (error) {
      this.logger.error(`Failed to revoke invite link for ${chatId}:`, error);
      throw error;
    }
  }

  /**
   * Approve chat join request
   * @param chatId - Chat ID or username
   * @param userId - User ID to approve
   */
  async approveChatJoinRequest(chatId: string, userId: string): Promise<void> {
    if (!this.bot) {
      throw new Error("Telegram bot not initialized");
    }

    try {
      await this.bot.approveChatJoinRequest(chatId, parseInt(userId, 10));
    } catch (error) {
      this.logger.error(`Failed to approve join request for user ${userId} in ${chatId}:`, error);
      throw error;
    }
  }

  /**
   * Decline chat join request
   * @param chatId - Chat ID or username
   * @param userId - User ID to decline
   */
  async declineChatJoinRequest(chatId: string, userId: string): Promise<void> {
    if (!this.bot) {
      throw new Error("Telegram bot not initialized");
    }

    try {
      await this.bot.declineChatJoinRequest(chatId, parseInt(userId, 10));
    } catch (error) {
      this.logger.error(`Failed to decline join request for user ${userId} in ${chatId}:`, error);
      throw error;
    }
  }

  /**
   * Get user profile photos
   * @param userId - User ID
   * @param options - Optional parameters
   * @returns Promise resolving to user profile photos
   */
  async getUserProfilePhotos(
    userId: string,
    options?: {
      offset?: number;
      limit?: number;
    }
  ): Promise<{
    totalCount: number;
    photos: Array<Array<{ fileId: string; fileUniqueId: string; width: number; height: number; fileSize?: number }>>;
  }> {
    if (!this.bot) {
      throw new Error("Telegram bot not initialized");
    }

    try {
      const photosInfo = await this.bot.getUserProfilePhotos(parseInt(userId, 10), {
        offset: options?.offset || 0,
        limit: options?.limit || 100,
      });

      return {
        totalCount: photosInfo.total_count,
        photos: photosInfo.photos.map((photoArray: any[]) =>
          photoArray.map((photo: any) => ({
            fileId: photo.file_id,
            fileUniqueId: photo.file_unique_id,
            width: photo.width,
            height: photo.height,
            fileSize: photo.file_size,
          }))
        ),
      };
    } catch (error) {
      this.logger.error(`Failed to get user profile photos for ${userId}:`, error);
      throw error;
    }
  }

  /**
   * Get forum topic icon stickers
   * @returns Promise resolving to array of sticker objects
   */
  async getForumTopicIconStickers(): Promise<Array<{ fileId: string; fileUniqueId: string; width: number; height: number; isAnimated: boolean; isVideo: boolean }>> {
    if (!this.bot) {
      throw new Error("Telegram bot not initialized");
    }

    try {
      const stickers = await this.bot.getForumTopicIconStickers();

      return stickers.map((sticker: any) => ({
        fileId: sticker.file_id,
        fileUniqueId: sticker.file_unique_id,
        width: sticker.width,
        height: sticker.height,
        isAnimated: sticker.is_animated,
        isVideo: sticker.is_video,
      }));
    } catch (error) {
      this.logger.error("Failed to get forum topic icon stickers:", error);
      throw error;
    }
  }

  /**
   * Create a forum topic
   * @param chatId - Chat ID or username (must be a supergroup)
   * @param options - Topic options including name
   * @returns Promise resolving to created topic info
   */
  async createForumTopic(
    chatId: string,
    options: { name: string; iconColor?: number; iconCustomEmojiId?: string }
  ): Promise<{
    messageId: number;
    name: string;
    iconColor: number;
    iconCustomEmojiId?: string;
    threadId: number;
  }> {
    if (!this.bot) {
      throw new Error("Telegram bot not initialized");
    }

    try {
      const topicOptions: any = {};
      if (options?.iconColor !== undefined) topicOptions.icon_color = options.iconColor;
      if (options?.iconCustomEmojiId !== undefined) topicOptions.icon_custom_emoji_id = options.iconCustomEmojiId;

      const topic = await this.bot.createForumTopic(chatId, options.name, topicOptions);

      return {
        messageId: topic.message_id || topic.message_thread_id,
        name: topic.name,
        iconColor: topic.icon_color || 0,
        iconCustomEmojiId: topic.icon_custom_emoji_id,
        threadId: topic.message_thread_id,
      };
    } catch (error) {
      this.logger.error(`Failed to create forum topic in ${chatId}:`, error);
      throw error;
    }
  }

  /**
   * Edit a forum topic
   * @param chatId - Chat ID or username
   * @param topicId - Forum topic identifier
   * @param name - New topic name
   * @param iconCustomEmojiId - Optional custom emoji ID
   */
  async editForumTopic(
    chatId: string,
    topicId: number,
    name: string,
    iconCustomEmojiId?: string
  ): Promise<void> {
    if (!this.bot) {
      throw new Error("Telegram bot not initialized");
    }

    try {
      const topicOptions: any = { name };
      if (iconCustomEmojiId !== undefined) topicOptions.icon_custom_emoji_id = iconCustomEmojiId;

      await this.bot.editForumTopic(chatId, topicId, topicOptions);
    } catch (error) {
      this.logger.error(`Failed to edit forum topic ${topicId} in ${chatId}:`, error);
      throw error;
    }
  }

  /**
   * Close a forum topic
   * @param chatId - Chat ID or username
   * @param messageThreadId - Forum topic identifier
   */
  async closeForumTopic(chatId: string, messageThreadId: number): Promise<void> {
    if (!this.bot) {
      throw new Error("Telegram bot not initialized");
    }

    try {
      await this.bot.closeForumTopic(chatId, messageThreadId);
    } catch (error) {
      this.logger.error(`Failed to close forum topic ${messageThreadId} in ${chatId}:`, error);
      throw error;
    }
  }

  /**
   * Reopen a forum topic
   * @param chatId - Chat ID or username
   * @param messageThreadId - Forum topic identifier
   */
  async reopenForumTopic(chatId: string, messageThreadId: number): Promise<void> {
    if (!this.bot) {
      throw new Error("Telegram bot not initialized");
    }

    try {
      await this.bot.reopenForumTopic(chatId, messageThreadId);
    } catch (error) {
      this.logger.error(`Failed to reopen forum topic ${messageThreadId} in ${chatId}:`, error);
      throw error;
    }
  }

  /**
   * Delete a forum topic
   * @param chatId - Chat ID or username
   * @param messageThreadId - Forum topic identifier
   */
  async deleteForumTopic(chatId: string, messageThreadId: number): Promise<void> {
    if (!this.bot) {
      throw new Error("Telegram bot not initialized");
    }

    try {
      await this.bot.deleteForumTopic(chatId, messageThreadId);
    } catch (error) {
      this.logger.error(`Failed to delete forum topic ${messageThreadId} in ${chatId}:`, error);
      throw error;
    }
  }

  /**
   * Unpin all messages in a forum topic
   * @param chatId - Chat ID or username
   * @param messageThreadId - Forum topic identifier
   */
  async unpinAllForumTopicMessages(chatId: string, messageThreadId: number): Promise<void> {
    if (!this.bot) {
      throw new Error("Telegram bot not initialized");
    }

    try {
      await this.bot.unpinAllForumTopicMessages(chatId, messageThreadId);
    } catch (error) {
      this.logger.error(`Failed to unpin all messages in forum topic ${messageThreadId} in ${chatId}:`, error);
      throw error;
    }
  }

  /**
   * Edit the 'General' forum topic
   * @param chatId - Chat ID or username
   * @param name - New topic name (1-128 characters)
   */
  async editGeneralForumTopic(chatId: string, name: string): Promise<void> {
    if (!this.bot) {
      throw new Error("Telegram bot not initialized");
    }

    try {
      await this.bot.editGeneralForumTopic(chatId, name);
    } catch (error) {
      this.logger.error(`Failed to edit General forum topic in ${chatId}:`, error);
      throw error;
    }
  }

  /**
   * Close the 'General' forum topic
   * @param chatId - Chat ID or username
   */
  async closeGeneralForumTopic(chatId: string): Promise<void> {
    if (!this.bot) {
      throw new Error("Telegram bot not initialized");
    }

    try {
      await this.bot.closeGeneralForumTopic(chatId);
    } catch (error) {
      this.logger.error(`Failed to close General forum topic in ${chatId}:`, error);
      throw error;
    }
  }

  /**
   * Reopen the 'General' forum topic
   * @param chatId - Chat ID or username
   */
  async reopenGeneralForumTopic(chatId: string): Promise<void> {
    if (!this.bot) {
      throw new Error("Telegram bot not initialized");
    }

    try {
      await this.bot.reopenGeneralForumTopic(chatId);
    } catch (error) {
      this.logger.error(`Failed to reopen General forum topic in ${chatId}:`, error);
      throw error;
    }
  }

  /**
   * Hide the 'General' forum topic
   * @param chatId - Chat ID or username
   */
  async hideGeneralForumTopic(chatId: string): Promise<void> {
    if (!this.bot) {
      throw new Error("Telegram bot not initialized");
    }

    try {
      await this.bot.hideGeneralForumTopic(chatId);
    } catch (error) {
      this.logger.error(`Failed to hide General forum topic in ${chatId}:`, error);
      throw error;
    }
  }

  /**
   * Unhide the 'General' forum topic
   * @param chatId - Chat ID or username
   */
  async unhideGeneralForumTopic(chatId: string): Promise<void> {
    if (!this.bot) {
      throw new Error("Telegram bot not initialized");
    }

    try {
      await this.bot.unhideGeneralForumTopic(chatId);
    } catch (error) {
      this.logger.error(`Failed to unhide General forum topic in ${chatId}:`, error);
      throw error;
    }
  }

  /**
   * Unpin all messages in the 'General' forum topic
   * @param chatId - Chat ID or username
   */
  async unpinAllGeneralForumTopicMessages(chatId: string): Promise<void> {
    if (!this.bot) {
      throw new Error("Telegram bot not initialized");
    }

    try {
      await this.bot.unpinAllGeneralForumTopicMessages(chatId);
    } catch (error) {
      this.logger.error(`Failed to unpin all messages in General forum topic in ${chatId}:`, error);
      throw error;
    }
  }

  /**
   * Leave a chat (group, supergroup, or channel)
   * @param chatId - Chat ID or username
   */
  async leaveChat(chatId: string): Promise<void> {
    if (!this.bot) {
      throw new Error("Telegram bot not initialized");
    }

    try {
      await this.bot.leaveChat(chatId);
    } catch (error) {
      this.logger.error(`Failed to leave chat ${chatId}:`, error);
      throw error;
    }
  }

  /**
   * Platform-specific cleanup logic
   */
  protected override async onDestroy(): Promise<void> {
    // Remove event listeners before stopping polling
    if (this.bot) {
      if (this.boundMessageHandler) {
        this.bot.off("message", this.boundMessageHandler);
      }
      if (this.boundCallbackHandler) {
        this.bot.off("callback_query", this.boundCallbackHandler);
      }
      if (this.boundPollingHandler) {
        this.bot.off("polling", this.boundPollingHandler);
      }
      if (this.boundPollingErrorHandler) {
        this.bot.off("polling_error", this.boundPollingErrorHandler);
      }
      await this.bot.stopPolling();
    }

    // Clear bound handlers
    this.boundMessageHandler = undefined;
    this.boundCallbackHandler = undefined;
    this.boundPollingHandler = undefined;
    this.boundPollingErrorHandler = undefined;

    this.bot = null;
    this.targetTypeCache.clear(); // Clear cache on destroy

    // Clean up performance features
    if (this.cachedClient) {
      this.cachedClient.clearCache();
      this.cachedClient = null;
    }
    if (this.requestQueue) {
      this.requestQueue.clear();
      this.requestQueue = null;
    }
  }

  /**
   * 解析目标类型，支持缓存和智能推断
   *
   * @param target - 目标 ID
   * @param explicitType - 用户明确指定的类型
   * @returns 推断的目标类型
   * @throws 当无法推断且未明确指定时抛出错误
   */
  private resolveTargetType(target: string, explicitType?: TargetType): TargetType {
    // 1. 用户明确指定了类型 - 记住并返回
    if (explicitType) {
      this.targetTypeCache.set(target, explicitType);
      return explicitType;
    }

    // 2. 从缓存查找
    const cached = this.targetTypeCache.get(target);
    if (cached) {
      return cached;
    }

    // 3. 尝试从 ID 格式推断
    const inferred = inferTargetType(target);
    if (inferred) {
      this.targetTypeCache.set(target, inferred);
      return inferred;
    }

    // 4. 实在无法推断 - 返回默认值（Telegram 大多数情况下可以推断到这里）
    // 对于 Telegram，如果到这里，说明是非常规 ID，保守处理
    return 'user'; // 默认当作用户
  }

  /**
   * 便捷方法：发送消息给用户
   */
  async sendToUser(userId: string, text: string, options?: Omit<SendOptions, 'targetType'>): Promise<SendResult> {
    return this.send(userId, { text }, { ...options, targetType: 'user' });
  }

  /**
   * 便捷方法：发送消息到群组
   */
  async sendToGroup(groupId: string, text: string, options?: Omit<SendOptions, 'targetType'>): Promise<SendResult> {
    return this.send(groupId, { text }, { ...options, targetType: 'group' });
  }

  /**
   * 便捷方法：发送消息到频道
   */
  async sendToChannel(channelId: string, text: string, options?: Omit<SendOptions, 'targetType'>): Promise<SendResult> {
    return this.send(channelId, { text }, { ...options, targetType: 'channel' });
  }

  /**
   * Handle incoming Telegram message
   */
  private handleTelegramMessage(msg: any): void {
    try {
      // Debug: Log raw message for troubleshooting
      this.logger.info(`📨 TG RAW: chat_id=${msg.chat.id}, type=${msg.chat.type}, text="${msg.text?.substring(0, 50)}", entities=${JSON.stringify(msg.entities?.map((e: any) => e.type))}`);

      // 直接使用原始 Telegram ID
      const chatId = msg.chat.id.toString();

      const isGroup = msg.chat.type === "supergroup" || msg.chat.type === "group";
      const isChannel = msg.chat.type === "channel";

      const from: Participant = {
        id: msg.from?.id.toString() || chatId,
        type: isGroup ? "group" : isChannel ? "channel" : "user",
        name: msg.chat.title || msg.from?.first_name || msg.from?.username || msg.chat.username,
        username: msg.from?.username,
        avatar: msg.from?.photo?.small_file_id || undefined,
      };

      const to: Participant = {
        id: chatId,
        type: isGroup ? "group" : isChannel ? "channel" : "user",
        name: msg.chat.title || msg.chat.username || chatId,
      };

      const content: MessageContent = {};

      // Handle different message types
      if (msg.text) {
        content.text = msg.text;
      } else if (msg.photo) {
        content.mediaUrl = msg.photo[msg.photo.length - 1].file_id;
        content.mediaType = "image";
        if (msg.caption) content.text = msg.caption;
      } else if (msg.video) {
        content.mediaUrl = msg.video.file_id;
        content.mediaType = "video";
        if (msg.caption) content.text = msg.caption;
      } else if (msg.voice) {
        content.mediaUrl = msg.voice.file_id;
        content.mediaType = "audio";
        content.voice = { url: msg.voice.file_id, duration: msg.voice.duration };
        if (msg.caption) content.text = msg.caption;
      } else if (msg.audio) {
        content.mediaUrl = msg.audio.file_id;
        content.mediaType = "audio";
        if (msg.caption) content.text = msg.caption;
      } else if (msg.document) {
        content.mediaUrl = msg.document.file_id;
        content.mediaType = "file";
        if (msg.caption) content.text = msg.caption;
      } else if (msg.sticker) {
        content.stickerId = msg.sticker.file_id;
      } else if (msg.contact) {
        // Handle contact message type
        content.text = `Contact: ${msg.contact.first_name}${msg.contact.last_name ? ' ' + msg.contact.last_name : ''}`;
        content.contact = {
          phoneNumber: msg.contact.phone_number,
          firstName: msg.contact.first_name,
          lastName: msg.contact.last_name,
        };
      } else if (msg.location) {
        // Handle location message type
        content.text = msg.location.title
          ? `Location: ${msg.location.title}`
          : `Location: ${msg.location.latitude}, ${msg.location.longitude}`;
        content.location = {
          latitude: msg.location.latitude,
          longitude: msg.location.longitude,
        };
      } else if (msg.venue) {
        // Handle venue message type - store in location with title (address not supported in type)
        content.text = `Venue: ${msg.venue.title}${msg.venue.address ? ', ' + msg.venue.address : ''}`;
        content.location = {
          latitude: msg.venue.location.latitude,
          longitude: msg.venue.location.longitude,
          title: msg.venue.title,
        };
      } else if (msg.poll) {
        // Handle poll message type - store as text since poll content not in type
        content.text = `Poll: ${msg.poll.question}`;
      } else if (msg.dice) {
        // Handle dice message type - store as text
        content.text = `Dice: ${msg.dice.emoji} = ${msg.dice.value}`;
      } else if (msg.game) {
        // Handle game message type - store as text since game content not in type
        content.text = `Game: ${msg.game.title}`;
      }

      const replyTo: ReplyReference | undefined = msg.reply_to_message
        ? {
            messageId: `${chatId}:${msg.reply_to_message.message_id}`,
            text: msg.reply_to_message.text,
          }
        : undefined;

      // Handle thread info for forum topics
      const thread: ThreadInfo | undefined = msg.message_thread_id
        ? { id: String(msg.message_thread_id) }
        : msg.is_topic_message
          ? { id: String(msg.message_thread_id) }
          : undefined;

      // Determine message type
      let messageType: Message["type"] = "text";
      if (msg.sticker) {
        messageType = "sticker";
      } else if (msg.photo || msg.video || msg.voice || msg.audio || msg.document) {
        messageType = "media";
      } else if (msg.contact || msg.location || msg.venue) {
        messageType = "location";
      } else if (msg.poll || msg.dice) {
        // poll and dice fall back to text type
        messageType = "text";
      } else if (msg.game) {
        messageType = "game";
      }

      const message: Message = {
        platform: this.platform,
        type: messageType,
        from,
        to,
        content,
        replyTo,
        thread,
        messageId: `${chatId}:${msg.message_id}`,
        timestamp: msg.date * 1000,
        raw: msg,
      };

      this.invokeMessageCallback(message);
    } catch (error) {
      this.logger.error("Failed to handle Telegram message:", error);
    }
  }

  /**
   * Handle callback query (button clicks)
   */
  private handleCallbackQuery(query: any): void {
    try {
      // 直接使用原始 Telegram ID
      const chatId = query.message.chat.id.toString();

      const from: Participant = {
        id: query.from.id.toString(),
        name: query.from.first_name + (query.from.last_name ? ` ${query.from.last_name}` : ""),
        username: query.from.username,
      };

      const to: Participant = {
        id: chatId,
        type: "user",
        name: query.message.chat.title || query.message.chat.username || chatId,
      };

      const message: Message = {
        platform: this.platform,
        type: "callback",
        from,
        to,
        content: {
          text: query.data || "",
        },
        replyTo: {
          messageId: `${chatId}:${query.message.message_id}`,
          text: query.message.text,
        },
        messageId: `${chatId}:${query.message.message_id}`,
        timestamp: Date.now(),
        raw: query,
      };

      this.invokeMessageCallback(message);

      // Answer the callback query to remove the loading state
      if (this.bot) {
        this.bot.answerCallbackQuery(query.id).catch((error: Error) => {
          this.logger.warn("Failed to answer callback query:", error);
        });
      }
    } catch (error) {
      this.logger.error("Failed to handle callback query:", error);
    }
  }

  // ============================================================================
  // Unified API Methods (Standardized across platforms)
  // ============================================================================

  /**
   * Create invite link
   */
  async createInvite(
    chatId: string,
    options?: import("@omnichat/core").InviteOptions
  ): Promise<import("@omnichat/core").InviteResult> {
    const telegramOptions: {
      name?: string;
      expireDate?: number;
      memberLimit?: number;
      createsJoinRequest?: boolean;
    } = {};

    if (options?.name) telegramOptions.name = options.name;
    if (options?.maxUses) telegramOptions.memberLimit = options.maxUses;
    if (options?.expiresInSeconds) {
      telegramOptions.expireDate = Math.floor(Date.now() / 1000) + options.expiresInSeconds;
    }
    if (options?.telegram?.createsJoinRequest !== undefined) {
      telegramOptions.createsJoinRequest = options.telegram.createsJoinRequest;
    }

    const result = await this.createChatInviteLink(chatId, telegramOptions);

    // Telegram API returns snake_case format
    return {
      url: result.invite_link,
      code: this.extractInviteCode(result.invite_link),
      creator: result.creator ? this.mapTelegramUserToParticipant(result.creator) : undefined,
      maxUses: result.member_limit,
      expiresAt: result.expire_date,
      isPrimary: result.is_primary,
      raw: result,
    };
  }

  /**
   * Get invites list
   */
  async getInvites(
    chatId: string
  ): Promise<import("@omnichat/core").InviteResult[]> {
    // Telegram doesn't have a "list invites" API
    // We can only get the primary invite link
    try {
      const link = await this.exportChatInviteLink(chatId);
      return [{
        url: link,
        code: this.extractInviteCode(link),
        isPrimary: true,
      }];
    } catch {
      return [];
    }
  }

  /**
   * Revoke invite
   */
  async revokeInvite(
    chatId: string,
    inviteCode: string
  ): Promise<import("@omnichat/core").Result<void>> {
    try {
      // For Telegram, inviteCode is the full URL
      await this.revokeChatInviteLink(chatId, inviteCode.startsWith("https://") ? inviteCode : `https://t.me/+${inviteCode}`);
      return { success: true };
    } catch (error: any) {
      return { success: false, error: error.message };
    }
  }

  /**
   * Pin message
   */
  async pinMessage(
    chatId: string,
    messageId: string,
    options?: import("@omnichat/core").PinOptions
  ): Promise<import("@omnichat/core").Result<void>> {
    try {
      const unifiedMessageId = `${chatId}:${messageId}`;
      await this.pinChatMessage(unifiedMessageId, {
        disableNotification: options?.silent,
      });
      return { success: true };
    } catch (error: any) {
      return { success: false, error: error.message };
    }
  }

  /**
   * Unpin message
   */
  async unpinMessage(
    chatId: string,
    messageId: string
  ): Promise<import("@omnichat/core").Result<void>> {
    try {
      const unifiedMessageId = `${chatId}:${messageId}`;
      await this.unpinChatMessage(unifiedMessageId);
      return { success: true };
    } catch (error: any) {
      return { success: false, error: error.message };
    }
  }

  /**
   * Get member info
   */
  async getMemberInfo(
    chatId: string,
    userId: string
  ): Promise<import("@omnichat/core").MemberInfo> {
    const member = await this.getChatMember(chatId, userId);
    return {
      id: member.id,
      name: member.name,
      username: member.username,
      avatar: member.avatar,
      roles: member.roles,
    };
  }

  /**
   * Get member count
   */
  async getMemberCount(chatId: string): Promise<number> {
    return this.getChatMemberCount(chatId);
  }

  /**
   * Get administrators
   */
  async getAdministrators(
    chatId: string
  ): Promise<import("@omnichat/core").MemberInfo[]> {
    const admins = await this.getChatAdministrators(chatId);
    return admins.map((admin) => ({
      id: admin.id,
      name: admin.name,
      username: admin.username,
      roles: admin.roles,
      isAdmin: true,
    }));
  }

  /**
   * Kick user
   */
  async kick(
    chatId: string,
    userId: string,
    options?: import("@omnichat/core").ModerationOptions
  ): Promise<import("@omnichat/core").Result<void>> {
    try {
      // In Telegram, kick = ban (but user can rejoin if not banned)
      // We use ban with revokeMessages option
      await this.banChatMember(chatId, userId, {
        untilDate: 0, // Permanent
        revokeMessages: options?.deleteMessages,
      });
      // Then immediately unban to allow rejoining (like kick)
      await this.unbanChatMember(chatId, userId, true);
      return { success: true };
    } catch (error: any) {
      return { success: false, error: error.message };
    }
  }

  /**
   * Ban user
   */
  async ban(
    chatId: string,
    userId: string,
    options?: import("@omnichat/core").ModerationOptions
  ): Promise<import("@omnichat/core").Result<void>> {
    try {
      await this.banChatMember(chatId, userId, {
        untilDate: options?.telegram?.untilDate,
        revokeMessages: options?.deleteMessages,
      });
      return { success: true };
    } catch (error: any) {
      return { success: false, error: error.message };
    }
  }

  /**
   * Unban user
   */
  async unban(
    chatId: string,
    userId: string
  ): Promise<import("@omnichat/core").Result<void>> {
    try {
      await this.unbanChatMember(chatId, userId);
      return { success: true };
    } catch (error: any) {
      return { success: false, error: error.message };
    }
  }

  /**
   * Mute user
   */
  async mute(
    chatId: string,
    userId: string,
    options: import("@omnichat/core").MuteOptions
  ): Promise<import("@omnichat/core").Result<void>> {
    try {
      const untilDate = options.durationSeconds
        ? Math.floor(Date.now() / 1000) + options.durationSeconds
        : 0;

      // Use restrictChatMember with limited permissions
      const permissions = options.telegram?.permissions || {
        canSendMessages: false,
        canSendAudios: false,
        canSendDocuments: false,
        canSendPhotos: false,
        canSendVideos: false,
        canSendVideoNotes: false,
        canSendVoiceNotes: false,
        canSendPolls: false,
        canSendOtherMessages: false,
        canAddWebPagePreviews: false,
        canChangeInfo: false,
        canInviteUsers: false,
        canPinMessages: false,
        canManageTopics: false,
      };

      await this.restrictChatMember(chatId, userId, permissions, {
        untilDate,
      });
      return { success: true };
    } catch (error: any) {
      return { success: false, error: error.message };
    }
  }

  /**
   * Unmute user
   */
  async unmute(
    chatId: string,
    userId: string
  ): Promise<import("@omnichat/core").Result<void>> {
    try {
      // Restore full permissions
      const fullPermissions = {
        canSendMessages: true,
        canSendAudios: true,
        canSendDocuments: true,
        canSendPhotos: true,
        canSendVideos: true,
        canSendVideoNotes: true,
        canSendVoiceNotes: true,
        canSendPolls: true,
        canSendOtherMessages: true,
        canAddWebPagePreviews: true,
        canChangeInfo: false, // These are typically admin-only
        canInviteUsers: true,
        canPinMessages: false,
        canManageTopics: false,
      };

      await this.restrictChatMember(chatId, userId, fullPermissions);
      return { success: true };
    } catch (error: any) {
      return { success: false, error: error.message };
    }
  }

  /**
   * Set chat title
   */
  async setTitle(
    chatId: string,
    title: string
  ): Promise<import("@omnichat/core").Result<void>> {
    try {
      await this.setChatTitle(chatId, title);
      return { success: true };
    } catch (error: any) {
      return { success: false, error: error.message };
    }
  }

  /**
   * Set chat description
   */
  async setDescription(
    chatId: string,
    description: string
  ): Promise<import("@omnichat/core").Result<void>> {
    try {
      await this.setChatDescription(chatId, description || undefined);
      return { success: true };
    } catch (error: any) {
      return { success: false, error: error.message };
    }
  }

  /**
   * Create DM channel (just returns userId for Telegram)
   */
  async createDMChannel(userId: string): Promise<string> {
    // In Telegram, you can directly send messages to users by ID
    return userId;
  }

  // =========================================================================
  // Inline Mode
  // =========================================================================

  /**
   * Register a handler for inline queries
   * @param callback - Function to handle inline queries
   */
  onInlineQuery(
    callback: (query: import("@omnichat/core").InlineQuery) => void | Promise<import("@omnichat/core").InlineQueryResponse>
  ): void {
    if (!this.bot) {
      throw new Error("Telegram bot not initialized");
    }

    this.bot.on("inline_query", async (query: any) => {
      try {
        const inlineQuery: import("@omnichat/core").InlineQuery = {
          id: query.id,
          from: {
            id: String(query.from.id),
            name: query.from.first_name || "Unknown",
            username: query.from.username,
          },
          query: query.query || "",
          offset: query.offset || "",
          chatType: query.chat_type,
        };

        const result = await callback(inlineQuery);
        if (result) {
          await this.answerInlineQuery(query.id, result.results as any[], {
            nextOffset: result.nextOffset,
            switchPmText: result.switchPmText,
            switchPmParameter: result.switchPmParameter,
          });
        }
      } catch (error) {
        this.logger.error("Failed to handle inline query:", error);
      }
    });
  }

  /**
   * Answer an inline query with results
   */
  async answerInlineQuery(
    queryId: string,
    results: any[],
    options?: { nextOffset?: string; switchPmText?: string; switchPmParameter?: string }
  ): Promise<void> {
    if (!this.bot) {
      throw new Error("Telegram bot not initialized");
    }

    try {
      await this.bot.answerInlineQuery(queryId, results, {
        next_offset: options?.nextOffset,
        switch_pm_text: options?.switchPmText,
        switch_pm_parameter: options?.switchPmParameter,
      });
    } catch (error) {
      this.logger.error(`Failed to answer inline query ${queryId}:`, error);
      throw error;
    }
  }

  // =========================================================================
  // Games
  // =========================================================================

  /**
   * Send a game to a chat
   * @param target - Target chat ID
   * @param gameShortName - Short name of the game (from BotFather)
   * @param options - Optional parameters
   */
  async sendGame(target: string, gameShortName: string, options?: SendOptions): Promise<SendResult> {
    if (!this.bot) {
      throw new Error("Telegram bot not initialized");
    }

    try {
      const result = await this.bot.sendGame(target, gameShortName, {
        disable_notification: options?.silent,
        reply_to_message_id: options?.replyToMessageId,
      });

      return {
        platform: "telegram",
        messageId: `${target}:${result.message_id}`,
        chatId: target,
        timestamp: Date.now(),
      };
    } catch (error) {
      this.logger.error(`Failed to send game to ${target}:`, error);
      throw error;
    }
  }

  /**
   * Set the score of a user in a game
   * @param userId - User ID
   * @param score - New score (must be non-negative)
   * @param chatId - Chat ID (optional if using inlineMessageId)
   * @param messageId - Message ID (optional if using inlineMessageId)
   * @param force - Pass True if the high score is allowed to decrease
   * @param disableEditMessage - Pass True if the game message should not be automatically edited
   */
  async setGameScore(
    userId: string,
    score: number,
    chatId?: string,
    messageId?: string,
    force?: boolean,
    disableEditMessage?: boolean
  ): Promise<void> {
    if (!this.bot) {
      throw new Error("Telegram bot not initialized");
    }

    if (score < 0) {
      throw new Error("Score must be non-negative");
    }

    try {
      await this.bot.setGameScore(Number(userId), score, {
        chat_id: chatId,
        message_id: messageId ? Number(messageId.split(":")[1] || messageId) : undefined,
        force,
        disable_edit_message: disableEditMessage,
      });
    } catch (error) {
      this.logger.error(`Failed to set game score for user ${userId}:`, error);
      throw error;
    }
  }

  /**
   * Get high scores for a game
   * @param userId - User ID
   * @param chatId - Chat ID (optional if using inlineMessageId)
   * @param messageId - Message ID (optional if using inlineMessageId)
   */
  async getGameHighScores(
    userId: string,
    chatId?: string,
    messageId?: string
  ): Promise<Array<{ position: number; userId: string; score: number }>> {
    if (!this.bot) {
      throw new Error("Telegram bot not initialized");
    }

    try {
      const result = await this.bot.getGameHighScores(Number(userId), {
        chat_id: chatId,
        message_id: messageId ? Number(messageId.split(":")[1] || messageId) : undefined,
      });

      return result.map((score: any) => ({
        position: score.position,
        userId: String(score.user.id),
        score: score.score,
      }));
    } catch (error) {
      this.logger.error("Failed to get game high scores:", error);
      throw error;
    }
  }

  // Helper methods

  private extractInviteCode(url: string): string {
    // Extract code from https://t.me/+xxxxx or https://t.me/joinchat/xxxxx
    const match = url.match(/t\.me\/\+(.+)$/);
    if (match) return match[1];
    const match2 = url.match(/t\.me\/joinchat\/(.+)$/);
    if (match2) return match2[1];
    // Just return the last segment
    return url.split("/").pop() || url;
  }

  /**
   * Telegram user structure from API
   */
  private mapTelegramUserToParticipant(user: { id: number; first_name?: string; username?: string }): Participant {
    return {
      id: String(user.id),
      name: user.first_name || "Unknown",
      username: user.username,
      avatar: undefined, // Telegram requires separate API call for photos
    };
  }
}
