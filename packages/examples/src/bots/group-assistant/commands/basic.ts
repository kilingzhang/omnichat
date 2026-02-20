/**
 * Basic Commands
 * /start, /help, /id
 */

import type { CommandHandler } from "../types.js";
import { generateHelpText } from "../utils/help-text.js";
import { getCommands } from "./index.js";

export const startCommand: CommandHandler = {
  description: "欢迎消息和使用指南",
  handler: async (ctx) => {
    try {
      const welcomeText = [
        "👋 欢迎使用群组助手！",
        "",
        "我是一个实用的群组管理工具，可以帮助你：",
        "",
        "📋 群组管理",
        "   /welcome - 设置欢迎消息",
        "   /rules - 设置群组规则",
        "   /announce - 发送群组公告",
        "   /stats - 查看群组统计",
        "",
        "👥 成员管理",
        "   /warn - 警告成员",
        "   /mute - 禁言成员",
        "   /kick - 踢出成员",
        "   /ban - 封禁成员",
        "",
        "🛠️ 实用功能",
        "   /poll - 创建投票",
        "   /note - 保存笔记",
        "   /schedule - 定时消息",
        "   /dm - 测试私聊（Discord）",
        "",
        "🎮 Discord 专属",
        "   /selectmenu - 下拉菜单",
        "   /modal - 模态框表单",
        "   /mention - 用户选择器",
        "   /slash - 斜杠命令",
        "   /embed - 嵌入消息",
        "",
        "💡 发送 /help 查看所有命令的详细说明",
      ].join("\n");

      await ctx.reply({ text: welcomeText });
      console.log("✅ Welcome message sent");
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.error("❌ Error in start command:", message);
      await ctx.reply({ text: `❌ 发送欢迎消息失败: ${message}` });
    }
  },
};

export const helpCommand: CommandHandler = {
  description: "显示所有可用命令",
  handler: async (ctx) => {
    try {
      const helpText = generateHelpText(getCommands());
      await ctx.reply({ text: helpText });
      console.log("✅ Help message sent");
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.error("❌ Error in help command:", message);
      await ctx.reply({ text: `❌ 显示帮助失败: ${message}` });
    }
  },
};

export const idCommand: CommandHandler = {
  description: "获取 Chat ID 和 User ID（用于测试）",
  handler: async (ctx) => {
    try {
      console.log("📤 Command: /id");
      console.log("━━━━━━━━━━━━━━━━━━━━━━");
      console.log("📋 IDs for testing:");

      const platform = ctx.platform.toUpperCase();
      const chatType = ctx.chat?.type || "private";
      const isPrivateChat = chatType === "private";

      if (isPrivateChat) {
        // Private chat: chat ID is the same as user ID
        console.log("   Platform:", platform);
        console.log("   Chat Type: Private (Direct Message)");
        console.log("   Chat ID/User ID:", ctx.from.id);
        console.log("━━━━━━━━━━━━━━━━━━━━━━");

        const idInfo = [
          `🆔 Chat & User IDs (${platform})`,
          "",
          "📝 Chat Type: Private (Direct Message)",
          `👤 Your ID: ${ctx.from.id}`,
          "",
          "💡 For integration tests, use:",
          `   ${platform}_CHAT_ID=${ctx.from.id}`,
          `   ${platform}_USER_ID=${ctx.from.id}`,
          "",
          "⚠️ Note: In private chats, Chat ID = User ID",
        ];

        await ctx.reply({ text: idInfo.join("\n") });
      } else {
        // Group/Channel chat
        console.log("   Platform:", platform);
        console.log("   Chat Type:", chatType);
        console.log("   Chat ID:", ctx.chatId);
        console.log("   User ID:", ctx.from.id);
        console.log("━━━━━━━━━━━━━━━━━━━━━━");

        const idInfo = [
          `🆔 Chat & User IDs (${platform})`,
          "",
          `👥 Chat ID: ${ctx.chatId}`,
          `👤 User ID: ${ctx.from.id}`,
          `📝 Chat Type: ${chatType}`,
          "",
          "💡 Copy these for integration tests:",
          `   ${platform}_CHAT_ID=${ctx.chatId}`,
          `   ${platform}_USER_ID=${ctx.from.id}`,
        ];

        await ctx.reply({ text: idInfo.join("\n") });
      }

      console.log("✅ ID info sent");
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.error("❌ Error in id command:", message);
      await ctx.reply({ text: `❌ 获取 ID 失败: ${message}` });
    }
  },
};
