/**
 * Validation Utilities
 *
 * All functions use BaseContext format (ctx.text, ctx.chat.type, ctx.media.url)
 */

import type { BaseContext } from "@omnichat/core";
import { DISPLAY_LIMITS } from "../constants.js";

// Bot configuration storage - keyed by bot ID
const botConfigs = new Map<string, { username: string; id: string }>();

/**
 * Set bot configuration
 */
export function setBotConfig(botId: string, username: string, discordId?: string) {
  botConfigs.set(botId, {
    username: username.toLowerCase(),
    id: discordId || "",
  });
  console.log(`✅ Bot config set for ${botId}: @${username}${discordId ? ` (ID: ${discordId})` : ""}`);
}

/**
 * Get bot configuration
 */
export function getBotConfig(botId: string) {
  return botConfigs.get(botId);
}

/**
 * Check if bot is mentioned in the message
 * Supports:
 * - Telegram: @botname anywhere in the text
 * - Discord: <@bot_id> anywhere in the text
 */
export function isBotMentioned(ctx: BaseContext, botId?: string): boolean {
  const text = ctx.text;
  if (!text) return false;

  // If no bot ID provided, check all bots (for single-bot mode)
  const configsToCheck = botId
    ? [botConfigs.get(botId)].filter(Boolean)
    : Array.from(botConfigs.values());

  for (const config of configsToCheck) {
    if (!config) continue;

    // Check Discord format <@bot_id>
    if (config.id && text.includes(`<@${config.id}>`)) {
      console.log(`🔍 Bot mentioned via Discord format: <@${config.id}>`);
      return true;
    }

    // Check Telegram format @botname
    const botMentionPattern = new RegExp(`@${config.username}\\b`, 'i');
    if (botMentionPattern.test(text)) {
      console.log(`🔍 Bot mentioned via Telegram format: @${config.username}`);
      return true;
    }
  }

  console.log(`🔍 No bot mention found in text: "${text.substring(0, DISPLAY_LIMITS.BOT_MENTION_PREVIEW_LENGTH)}..."`);
  console.log(`🔍 Checking against bot configs:`, configsToCheck.map(c => c?.username));
  return false;
}

/**
 * Clean command text (remove @mention from anywhere)
 * Supports:
 * - Telegram: @botname
 * - Discord: <@bot_id>
 */
export function cleanCommandText(ctx: BaseContext, botId?: string): string {
  const text = ctx.text?.trim() || "";
  let cleaned = text;

  // If no bot ID provided, check all bots (for single-bot mode)
  const configsToCheck = botId
    ? [botConfigs.get(botId)].filter(Boolean)
    : Array.from(botConfigs.values());

  for (const config of configsToCheck) {
    if (!config) continue;

    // Remove Discord format <@bot_id>
    if (config.id) {
      cleaned = cleaned.replace(new RegExp(`<@${config.id}>\\s*`, 'gi'), '');
    }

    // Remove Telegram format @botname
    const botMentionPattern = new RegExp(`@${config.username}\\s*`, 'gi');
    cleaned = cleaned.replace(botMentionPattern, '').trim();
  }

  return cleaned.toLowerCase();
}

/**
 * Check if message is a command (starts with /)
 */
export function isCommand(ctx: BaseContext): boolean {
  const text = ctx.text?.trim();
  return !!text && text.startsWith('/');
}

/**
 * Check if message should be processed in group
 * - Commands (starting with /): always process without @ mention
 * - Non-commands in groups: only process if bot is mentioned
 */
export function shouldProcessInGroup(ctx: BaseContext, botId?: string): boolean {
  // In private chat, always process
  const chatType = ctx.chat?.type;
  if (chatType === "private") return true;

  // Commands are always processed in groups (no @ needed)
  if (isCommand(ctx)) return true;

  // Non-commands in groups: only process if bot is mentioned
  return isBotMentioned(ctx, botId);
}

/**
 * Check if message has media
 */
export function hasMedia(ctx: BaseContext): boolean {
  const mediaUrl = ctx.media?.url;
  return !!(mediaUrl && mediaUrl.startsWith("http"));
}
