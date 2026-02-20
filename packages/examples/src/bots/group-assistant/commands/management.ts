/**
 * Management Commands
 * /welcome, /rules, /announce, /stats
 */

import type { CommandHandler } from "../types.js";
import { getSDK } from "../types.js";
import type { BaseContext } from "@omnichat/core";
import { WelcomeService } from "../services/welcome-service.js";
import { StatsService } from "../services/stats-service.js";
import { NoteService } from "../services/note-service.js";
import { BOT_LIMITS, TIME_MS } from "@omnichat/core";

/**
 * Get chat ID from context
 */
function getChatId(ctx: BaseContext): string {
  return ctx.chatId;
}

export const welcomeCommand: CommandHandler = {
  description: "设置欢迎消息 [管理员]",
  usage: "/welcome <消息内容>",
  handler: async (ctx) => {
    try {
      const chatId = getChatId(ctx);
      const text = ctx.text || '';
      const args = text.split(" ").slice(1).join(" ");

      if (!args) {
        const current = WelcomeService.getWelcomeMessage(chatId);
        const response = current
          ? `📝 当前欢迎消息：\n\n${current}`
          : "❌ 未设置欢迎消息\n\n用法: /welcome <消息内容>\n\n💡 使用 {members} 来提及新成员";
        await ctx.reply({ text: response });
        return;
      }

      WelcomeService.setWelcomeMessage(chatId, args);
      await ctx.reply({ text: "✅ 欢迎消息已设置！" });
      console.log(`✅ Welcome message set for ${chatId}`);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.error("❌ Error in welcome command:", message);
      await ctx.reply({ text: `❌ 设置欢迎消息失败: ${message}` });
    }
  },
};

export const rulesCommand: CommandHandler = {
  description: "设置群组规则 [管理员]",
  usage: "/rules <规则内容>",
  handler: async (ctx) => {
    try {
      const chatId = getChatId(ctx);
      const text = ctx.text || '';
      const args = text.split(" ").slice(1).join(" ");

      if (!args) {
        const current = WelcomeService.getRules(chatId);
        const response = current
          ? `📜 当前群组规则：\n\n${current}`
          : "❌ 未设置群组规则\n\n用法: /rules <规则内容>";
        await ctx.reply({ text: response });
        return;
      }

      WelcomeService.setRules(chatId, args);
      await ctx.reply({ text: "✅ 群组规则已设置！" });
      console.log(`✅ Rules set for ${chatId}`);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.error("❌ Error in rules command:", message);
      await ctx.reply({ text: `❌ 设置群组规则失败: ${message}` });
    }
  },
};

export const announceCommand: CommandHandler = {
  description: "发送群组公告 [管理员]",
  usage: "/announce <公告内容>",
  handler: async (ctx) => {
    try {
      const chatId = getChatId(ctx);
      const text = ctx.text || '';
      const args = text.split(" ").slice(1).join(" ");

      if (!args) {
        await ctx.reply({ text: "❌ 请输入公告内容\n\n用法: /announce <公告内容>" });
        return;
      }

      // Create announcement
      NoteService.createAnnouncement(chatId, args, ctx.from.id);

      // Send to group
      const announcementText = `📢 公告\n\n${args}`;
      await ctx.reply({ text: announcementText });
      console.log(`✅ Announcement sent to ${chatId}`);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.error("❌ Error in announce command:", message);
      await ctx.reply({ text: `❌ 发送公告失败: ${message}` });
    }
  },
};

export const statsCommand: CommandHandler = {
  description: "查看群组统计信息",
  handler: async (ctx) => {
    try {
      const chatId = getChatId(ctx);
      const statsText = StatsService.formatStats(chatId);
      await ctx.reply({ text: statsText });
      console.log(`✅ Stats sent for ${chatId}`);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.error("❌ Error in stats command:", message);
      await ctx.reply({ text: `❌ 获取统计信息失败: ${message}` });
    }
  },
};

// Legacy commands (kept for compatibility but with better descriptions)
export const inviteCommand: CommandHandler = {
  description: "创建邀请链接",
  handler: async (ctx) => {
    try {
      console.log("📤 Command: /invite - Create invite link");
      const sdk = getSDK(ctx);
      const chatId = getChatId(ctx);

      // Check platform support using capability
      if (!sdk.supports(ctx.platform, "advanced.createInvite")) {
        await ctx.reply({
          text: "ℹ️ 此功能目前仅支持 Telegram\n⏳ 其他平台支持正在开发中...",
        });
        return;
      }

      const chatType = ctx.chat?.type || "private";
      if (chatType === "private") {
        await ctx.reply({
          text: "ℹ️ 邀请链接仅适用于群组和频道。\n\n💡 将 bot 添加到群组以测试此功能！",
        });
        return;
      }

      // Use unified API
      const invite = await sdk.createInvite(ctx.platform, chatId, {
        maxUses: BOT_LIMITS.INVITE_MAX_USES_DEFAULT,
        expiresInSeconds: Math.floor(TIME_MS.ONE_HOUR / 1000), // Convert ms to seconds
      });

      await ctx.reply({
        text: `✅ 邀请链接已创建！\n\n🔗 ${invite.url}\n\n⏰ 过期时间: ${invite.expiresAt ? new Date(invite.expiresAt).toLocaleString() : "无限"}\n👥 成员限制: ${invite.maxUses || "无限"}`,
      });

      console.log("✅ Invite link created:", invite.url);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.error("❌ Error in invite command:", message);
      await ctx.reply({
        text: `❌ 创建邀请链接失败: ${message}`,
      });
    }
  },
};
