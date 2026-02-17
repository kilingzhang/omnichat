/**
 * Telegram API client wrapper
 *
 * Provides caching, retry, and queue functionality
 */

import { Logger, createCache, withRetry } from '@omnichat/core';

/**
 * Telegram Chat information
 */
interface TelegramChat {
  id: number;
  type: 'private' | 'group' | 'supergroup' | 'channel';
  title?: string;
  username?: string;
  first_name?: string;
  last_name?: string;
}

/**
 * Telegram Chat Member
 */
interface TelegramChatMember {
  user: {
    id: number;
    is_bot: boolean;
    first_name: string;
    last_name?: string;
    username?: string;
  };
  status: 'creator' | 'administrator' | 'member' | 'restricted' | 'left' | 'kicked';
  custom_title?: string;
  is_anonymous?: boolean;
}

/**
 * Telegram Administrator (extends ChatMember)
 */
interface TelegramAdministrator extends TelegramChatMember {
  can_be_edited?: boolean;
  can_change_info?: boolean;
  can_post_messages?: boolean;
  can_edit_messages?: boolean;
  can_delete_messages?: boolean;
  can_invite_users?: boolean;
  can_restrict_members?: boolean;
  can_pin_messages?: boolean;
  can_promote_members?: boolean;
}

/**
 * Telegram Bot interface
 */
interface TelegramBot {
  getChat(chatId: string): Promise<TelegramChat>;
  getChatMembersCount(chatId: string): Promise<number>;
  getChatMember(chatId: string, userId: string): Promise<TelegramChatMember>;
  getChatAdministrators(chatId: string): Promise<TelegramAdministrator[]>;
  sendMessage(chatId: string, text: string, options?: Record<string, unknown>): Promise<unknown>;
  sendPhoto(chatId: string, photo: string, options?: Record<string, unknown>): Promise<unknown>;
  pinChatMessage(chatId: string, messageId: number, options?: Record<string, unknown>): Promise<unknown>;
}

/**
 * Cached API client
 */
export class CachedTelegramClient {
  private logger = new Logger('CachedClient');
  private chatInfoCache = createCache<TelegramChat | TelegramAdministrator[]>(60000); // 60 秒
  private memberCountCache = createCache<number>(30000); // 30 秒
  private memberInfoCache = createCache<TelegramChatMember>(30000); // 30 秒

  constructor(private bot: TelegramBot) {}

  /**
   * Get chat info (with cache)
   */
  async getChat(chatId: string): Promise<TelegramChat> {
    // Check cache first
    const cached = this.chatInfoCache.get(chatId);
    if (cached && !Array.isArray(cached)) {
      this.logger.debug(`Cache hit: getChat(${chatId})`);
      return cached;
    }

    // Cache miss, call API
    this.logger.debug(`Cache miss: getChat(${chatId})`);
    const chat = await withRetry(() => this.bot.getChat(chatId));
    this.chatInfoCache.set(chatId, chat);
    return chat;
  }

  /**
   * Get member count (with cache)
   */
  async getChatMemberCount(chatId: string): Promise<number> {
    const cached = this.memberCountCache.get(chatId);
    if (cached !== undefined) {
      this.logger.debug(`Cache hit: getChatMemberCount(${chatId})`);
      return cached;
    }

    this.logger.debug(`Cache miss: getChatMemberCount(${chatId})`);
    const count = await withRetry(() => this.bot.getChatMembersCount(chatId));
    this.memberCountCache.set(chatId, count);
    return count;
  }

  /**
   * Get member info (with cache)
   */
  async getChatMember(chatId: string, userId: string): Promise<TelegramChatMember> {
    const cacheKey = `${chatId}:${userId}`;
    const cached = this.memberInfoCache.get(cacheKey);
    if (cached) {
      this.logger.debug(`Cache hit: getChatMember(${cacheKey})`);
      return cached;
    }

    this.logger.debug(`Cache miss: getChatMember(${cacheKey})`);
    const member = await withRetry(() => this.bot.getChatMember(chatId, userId));
    this.memberInfoCache.set(cacheKey, member);
    return member;
  }

  /**
   * Get administrator list (with cache)
   */
  async getChatAdministrators(chatId: string): Promise<TelegramAdministrator[]> {
    const cacheKey = `admins:${chatId}`;
    const cached = this.chatInfoCache.get(cacheKey);
    if (cached && Array.isArray(cached)) {
      this.logger.debug(`Cache hit: getChatAdministrators(${chatId})`);
      return cached;
    }

    this.logger.debug(`Cache miss: getChatAdministrators(${chatId})`);
    const admins = await withRetry(() => this.bot.getChatAdministrators(chatId));
    this.chatInfoCache.set(cacheKey, admins);
    return admins;
  }

  /**
   * Send message (no cache)
   */
  async sendMessage(chatId: string, text: string, options?: Record<string, unknown>): Promise<unknown> {
    return withRetry(() => this.bot.sendMessage(chatId, text, options));
  }

  /**
   * Send photo (no cache)
   */
  async sendPhoto(chatId: string, photo: string, options?: Record<string, unknown>): Promise<unknown> {
    return withRetry(() => this.bot.sendPhoto(chatId, photo, options));
  }

  /**
   * Pin message (no cache)
   */
  async pinChatMessage(chatId: string, messageId: number, options?: Record<string, unknown>): Promise<unknown> {
    return withRetry(() => this.bot.pinChatMessage(chatId, messageId, options));
  }

  /**
   * Clear all caches
   */
  clearCache(): void {
    this.chatInfoCache.clear();
    this.memberCountCache.clear();
    this.memberInfoCache.clear();
    this.logger.debug('All caches cleared');
  }

  /**
   * Get cache stats
   */
  getCacheStats() {
    return {
      chatInfo: this.chatInfoCache.size(),
      memberCount: this.memberCountCache.size(),
      memberInfo: this.memberInfoCache.size(),
    };
  }
}
