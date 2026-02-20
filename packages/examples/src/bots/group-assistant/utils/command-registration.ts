/**
 * Command Registration Utilities
 * 使用统一的 Command Registry 和平台适配器注册命令
 */

import type { DiscordAdapter } from "@omnichat/discord";
import { TelegramCommandAdapter, DiscordCommandAdapter } from "@omnichat/core";
import { unifiedCommands } from "../unified-commands.js";

// Discord 上下文菜单命令（平台特有，不在统一命令中定义）
const DISCORD_CONTEXT_COMMANDS = [
  // User context menu (right-click on user) - NO description for context menus!
  { name: "查看用户信息", type: "UserCommand" as const },

  // Message context menu (right-click on message) - NO description for context menus!
  { name: "引用消息", type: "MessageCommand" as const },
  { name: "翻译消息", type: "MessageCommand" as const },
];

/**
 * 使用统一适配器注册 Telegram 命令（自动补全菜单）
 */
export async function registerTelegramCommands(telegramAdapter: unknown): Promise<void> {
  if (!telegramAdapter || typeof (telegramAdapter as any).registerCommands !== "function") {
    console.log("  Telegram adapter does not support command registration");
    return;
  }

  console.log(" 📝 Registering Telegram commands...");

  try {
    // 使用平台适配器转换命令格式
    const telegramCommands = TelegramCommandAdapter.toTelegramCommands(unifiedCommands);

    await (telegramAdapter as any).registerCommands(
      telegramCommands.map(c => ({ name: c.command, description: c.description }))
    );
    console.log(` ✅ Registered ${telegramCommands.length} Telegram commands`);
  } catch (error: any) {
    console.error(" ❌ Failed to register Telegram commands:", error.message);
  }
}

/**
 * 使用统一适配器注册 Discord 斜杠命令
 */
export async function registerDiscordCommands(discordAdapter: DiscordAdapter): Promise<void> {
  if (!discordAdapter || typeof discordAdapter.registerCommands !== "function") {
    console.log("  Discord adapter does not support command registration");
    return;
  }

  console.log(" 📝 Registering Discord slash commands...");

  try {
    // 使用平台适配器转换命令格式
    const discordCommands = DiscordCommandAdapter.toDiscordCommands(unifiedCommands);

    // 添加上下文菜单命令
    const allCommands = [...discordCommands, ...DISCORD_CONTEXT_COMMANDS];

    await discordAdapter.registerCommands(allCommands as any);
    console.log(` ✅ Registered ${allCommands.length} Discord commands`);
  } catch (error: any) {
    console.error(" ❌ Failed to register Discord commands:", error.message);
  }
}

/**
 * 获取统一命令列表
 */
export function getUnifiedCommands() {
  return unifiedCommands;
}
