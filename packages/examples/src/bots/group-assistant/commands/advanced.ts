/**
 * Moderation Commands
 * /warn, /mute, /kick, /ban
 */

import type { CommandHandler } from "../types.js";
import { getSDK } from "../types.js";
import type { BaseContext } from "@omnichat/core";
import { ModerationService } from "../services/moderation-service.js";

/**
 * Get chat ID from context
 */
function getChatId(ctx: BaseContext): string {
  return ctx.chatId;
}

export const warnCommand: CommandHandler = {
  description: "警告成员 [管理员]",
  usage: "/warn @用户名 <原因>",
  handler: async (ctx) => {
    const chatId = getChatId(ctx);
    const text = ctx.text || '';
    const args = text.split(" ").slice(1);
    const username = args[0]?.replace("@", "");
    const reason = args.slice(1).join(" ") || "违反群组规则";

    if (!username) {
      await ctx.reply({
        text: "❌ 请指定要警告的用户\n\n用法: /warn @用户名 <原因>",
      });
      return;
    }

    // In a real implementation, you would look up the userId from username
    // For now, use username as userId
    const userId = username;

    const warning = ModerationService.warnUser(chatId, userId, reason, ctx.from.id);
    const warningCount = ModerationService.getWarningCount(chatId, userId);

    const response = [
      `⚠️ 用户警告`,
      "",
      `👤 用户: @${username}`,
      `📝 原因: ${reason}`,
      `🔢 警告次数: ${warningCount}`,
      "",
      warningCount >= 3 ? "⚠️ 该用户已收到多次警告，建议采取进一步措施" : "💡 请用户遵守群组规则",
    ];

    await ctx.reply({ text: response.join("\n") });
    console.log(`⚠️ User ${username} warned in ${chatId}`);
  },
};

export const muteCommand: CommandHandler = {
  description: "禁言成员 [管理员]",
  usage: "/mute @用户名 <时长>",
  handler: async (ctx) => {
    const chatId = getChatId(ctx);
    const text = ctx.text || '';
    const args = text.split(" ").slice(1);
    const username = args[0]?.replace("@", "");
    const durationStr = args[1] || "1h";

    if (!username) {
      await ctx.reply({
        text: "❌ 请指定要禁言的用户\n\n用法: /mute @用户名 <时长>\n\n时长格式: 1h, 30m, 1d",
      });
      return;
    }

    const duration = ModerationService.parseDuration(durationStr);
    if (!duration) {
      await ctx.reply({
        text: "❌ 无效的时长格式\n\n支持格式: 1h, 30m, 1d\n• h = 小时\n• m = 分钟\n• d = 天",
      });
      return;
    }

    const userId = username;
    ModerationService.muteUser(chatId, userId, duration, undefined, ctx.from.id);

    const durationText = ModerationService.formatDuration(duration);
    const response = [
      `🔇 用户已禁言`,
      "",
      `👤 用户: @${username}`,
      `⏰ 时长: ${durationText}`,
      "",
      "💡 禁言期间用户无法发送消息",
    ];

    await ctx.reply({ text: response.join("\n") });
    console.log(`🔇 User ${username} muted for ${durationText} in ${chatId}`);
  },
};

export const kickCommand: CommandHandler = {
  description: "踢出成员 [管理员]",
  usage: "/kick @用户名 <原因>",
  handler: async (ctx) => {
    const chatId = getChatId(ctx);
    const text = ctx.text || '';
    const args = text.split(" ").slice(1);
    const username = args[0]?.replace("@", "");
    const reason = args.slice(1).join(" ") || "违反群组规则";

    if (!username) {
      await ctx.reply({
        text: "❌ 请指定要踢出的用户\n\n用法: /kick @用户名 <原因>",
      });
      return;
    }

    const userId = username;
    ModerationService.recordKick(chatId, userId, reason, ctx.from.id);

    const response = [
      `👞 用户已踢出`,
      "",
      `👤 用户: @${username}`,
      `📝 原因: ${reason}`,
      "",
      "💡 用户可以重新加入群组",
    ];

    await ctx.reply({ text: response.join("\n") });
    console.log(`👞 User ${username} kicked from ${chatId}`);
  },
};

export const banCommand: CommandHandler = {
  description: "封禁成员 [管理员]",
  usage: "/ban @用户名 <原因>",
  handler: async (ctx) => {
    const chatId = getChatId(ctx);
    const text = ctx.text || '';
    const args = text.split(" ").slice(1);
    const username = args[0]?.replace("@", "");
    const reason = args.slice(1).join(" ") || "严重违反群组规则";

    if (!username) {
      await ctx.reply({
        text: "❌ 请指定要封禁的用户\n\n用法: /ban @用户名 <原因>",
      });
      return;
    }

    const userId = username;
    ModerationService.recordBan(chatId, userId, reason, ctx.from.id);

    const response = [
      `🚫 用户已封禁`,
      "",
      `👤 用户: @${username}`,
      `📝 原因: ${reason}`,
      "",
      "💡 用户无法重新加入群组",
    ];

    await ctx.reply({ text: response.join("\n") });
    console.log(`🚫 User ${username} banned from ${chatId}`);
  },
};

// Legacy commands (kept for compatibility)
export const advancedCommand: CommandHandler = {
  description: "显示高级功能",
  handler: async (ctx) => {
    const sdk = getSDK(ctx);
    const caps = sdk.getCapabilities(ctx.platform);
    const advancedText = [
      "🚀 高级功能\n━━━━━━━━━━━━━━━━━━━━━\n",
      "✅ 可用功能:",
    ];

    if (caps?.advanced) {
      if (caps.advanced.inline) advancedText.push("   • Inline Mode");
      if (caps.advanced.deepLinks) advancedText.push("   • Deep Links");
      if (caps.advanced.miniApps) advancedText.push("   • Mini Apps (Web Apps)");
      if (caps.advanced.topics) advancedText.push("   • Forum Topics");
    }

    await ctx.reply({ text: advancedText.join("\n") });
  },
};

export const capsCommand: CommandHandler = {
  description: "显示能力矩阵",
  handler: async (ctx) => {
    const sdk = getSDK(ctx);
    const caps = sdk.getCapabilities(ctx.platform);
    if (!caps) {
      await ctx.reply({ text: "❌ 无可用能力数据" });
      return;
    }

    const capsText = [
      "📊 平台能力\n━━━━━━━━━━━━━━━━━━━━━\n",
      "🔹 基础功能:",
      `  发送文本: ${caps.base?.sendText ? "✅" : "❌"}`,
      `  发送媒体: ${caps.base?.sendMedia ? "✅" : "❌"}`,
      `  接收消息: ${caps.base?.receive ? "✅" : "❌"}`,
      "",
      "🔹 交互功能:",
      `  按钮: ${caps.interaction?.buttons ? "✅" : "❌"}`,
      `  投票: ${caps.interaction?.polls ? "✅" : "❌"}`,
      `  反应: ${caps.interaction?.reactions ? "✅" : "❌"}`,
      "",
      "🔹 管理功能:",
      `  踢出: ${caps.management?.kick ? "✅" : "❌"}`,
      `  封禁: ${caps.management?.ban ? "✅" : "❌"}`,
      `  超时: ${caps.management?.timeout ? "✅" : "❌"}`,
    ];

    await ctx.reply({ text: capsText.join("\n") });
  },
};

export const inlineCommand: CommandHandler = {
  description: "测试 Inline Mode 设置",
  handler: async (ctx) => {
    const sdk = getSDK(ctx);
    if (!sdk.supports(ctx.platform, "advanced.inline")) {
      await ctx.reply({
        text: "❌ Inline Mode 未启用\n\n💡 启用方法:\n1. 发送给 @BotFather\n2. /setinline\n3. 选择你的 bot\n4. 设置占位符文本",
      });
      return;
    }

    await ctx.reply({
      text: "✅ Inline Mode 可用！\n\n💡 测试方法:\n在任何聊天中输入: @imsdkbot <查询>\n\n📝 示例: @imsdkbot test",
    });
  },
};
