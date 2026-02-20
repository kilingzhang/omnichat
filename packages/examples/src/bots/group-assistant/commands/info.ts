/**
 * Info Commands
 * /info [media|user|msg]
 */

import type { CommandHandler } from "../types.js";
import { getSDK } from "../types.js";

export const guildCommand: CommandHandler = {
  description: "查看服务器信息 [Discord]",
  handler: async (ctx) => {
    const sdk = getSDK(ctx);

    if (ctx.platform !== "discord") {
      await ctx.reply({
        text: "ℹ️ 此命令仅支持 Discord",
      });
      return;
    }

    try {
      // Use unified API
      const guilds = await sdk.getGuilds(ctx.platform);

      if (guilds && guilds.length > 0) {
        const guildList = guilds.map(guild =>
          `📢 **${guild.name}**\n` +
          `   ID: ${guild.id}\n` +
          `   成员数: ${guild.memberCount || "未知"}`
        );

        const response = [
          `🏰 Discord 服务器列表\n`,
          `📊 共 ${guilds.length} 个服务器\n`,
          ...guildList,
        ].join("\n");

        await ctx.reply({ text: response });
        console.log("✅ Guild info sent");
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.error("❌ Failed to get guild info:", message);
      await ctx.reply({
        text: `❌ 获取服务器信息失败: ${message}`,
      });
    }
  },
};

export const infoCommand: CommandHandler = {
  description: "获取信息 /info [media|user|msg]",
  handler: async (ctx) => {
    try {
      const text = ctx.text?.trim() || "";
      const args = text.split(" ");
      const target = args[1];

      console.log("📤 Command: /info", target || "[no args]");

      if (!target) {
        // 没有参数时显示当前消息的基本信息
        const response = [
          `📊 当前消息信息:`,
          `类型: ${ctx.media?.type || "文本"}`,
          `消息ID: ${ctx.messageId}`,
          `发送者: ${ctx.from.name || ctx.from.id}`,
          `发送者ID: ${ctx.from.id}`,
        ];
        if (ctx.media?.url) {
          response.push(`媒体URL: ${ctx.media.url}`);
        }
        if (ctx.text) {
          response.push(`文本: ${ctx.text}`);
        }

        await ctx.reply({ text: response.join("\n") });
        console.log("✅ Message info sent");
        return;
      }

      if (target === "media") {
        const hasMedia = ctx.media?.url;
        if (!hasMedia) {
          await ctx.reply({ text: "❓ This message has no media" });
          console.log("⚠️ No media found");
        } else {
          await ctx.reply({
            text: `📊 Media Info:\n\nType: ${ctx.media?.type}\nURL: ${ctx.media?.url}\nMessage ID: ${ctx.messageId}`,
          });
          console.log("✅ Media info sent");
        }
      } else if (target === "user") {
        await ctx.reply({
          text: `👤 User Info:\n\nName: ${ctx.from.name || "N/A"}\nID: ${ctx.from.id}`,
        });
        console.log("✅ User info sent");
      } else if (target === "msg") {
        await ctx.reply({
          text: `📨 Message Info:\n\nID: ${ctx.messageId}\nFrom: ${ctx.from.id}\nText: ${ctx.text || "[No text]"}`,
        });
        console.log("✅ Message info sent");
      } else {
        await ctx.reply({ text: "❓ Unknown info type. Try: media, user, msg" });
        console.log("⚠️ Unknown target");
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.error("❌ Error in info command:", message);
      await ctx.reply({ text: `❌ 获取信息失败: ${message}` });
    }
  },
};
