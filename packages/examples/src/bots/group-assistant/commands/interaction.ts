/**
 * Feature Commands
 * /poll, /note, /schedule
 */

import type { CommandHandler } from "../types.js";
import { getSDK, getTelegramAdapter, getDiscordAdapter } from "../types.js";
import type { BaseContext } from "@omnichat/core";
import { PollService } from "../services/poll-service.js";
import { NoteService } from "../services/note-service.js";
import { ModerationService } from "../services/moderation-service.js";
import { DISCORD_LIMITS } from "@omnichat/core";
import { PLATFORM_COLORS, DISPLAY_LIMITS } from "../constants.js";

/**
 * Get chat ID from context
 */
function getChatId(ctx: BaseContext): string {
  return ctx.chatId;
}

export const pollCommand: CommandHandler = {
  description: "创建投票",
  usage: "/poll <问题>\n1. 选项1\n2. 选项2",
  handler: async (ctx) => {
    try {
      const sdk = getSDK(ctx);
      const chatId = getChatId(ctx);
      const text = ctx.text || '';
      const content = text.split(" ").slice(1).join(" ");

      if (!content) {
        await ctx.reply({
          text: "❌ 请输入投票内容\n\n用法: /poll <问题>\n1. 选项1\n2. 选项2\n\n📝 示例:\n/poll 午餐吃什么？\n1. 麦当劳\n2. 肯德基\n3. 必胜客",
        });
        return;
      }

      const lines = content.split("\n");
      const question = lines[0];
      const options = PollService.parsePollOptions(lines.slice(1).join("\n"));

      if (options.length < 2) {
        await ctx.reply({
          text: "❌ 投票至少需要 2 个选项\n\n格式:\n/poll <问题>\n1. 选项1\n2. 选项2",
        });
        return;
      }

      // Try to use native poll for the platform
      if (ctx.platform === "telegram") {
        try {
          await sdk.sendPoll(ctx.platform, chatId, {
            question: question,
            options: options,
            multi: false, // 单选
          });
          console.log(`🗳️ Native Telegram poll created in ${chatId}`);
          return;
        } catch (error: any) {
          console.error("❌ Failed to send native poll:", error.message);
          // Fall through to text-based poll
        }
      }

      // Discord: Send poll with interactive buttons
      if (ctx.platform === "discord") {
        // Create buttons for each option
        const buttons = options.map((opt, idx) => ({
          text: `${idx + 1}. ${opt.substring(0, DISCORD_LIMITS.BUTTON_LABEL_MAX_LENGTH - DISPLAY_LIMITS.BUTTON_INDEX_RESERVED_LENGTH)}`,
          data: `poll_vote_${idx}`,
        }));

        // Group buttons into rows (Discord limit: 5 per row)
        // Note: Using typed button array for type safety
        const buttonRows: Array<Array<{ text: string; data: string }>> = [];
        for (let i = 0; i < buttons.length; i += DISCORD_LIMITS.BUTTONS_PER_ROW) {
          buttonRows.push(buttons.slice(i, i + DISCORD_LIMITS.BUTTONS_PER_ROW));
        }

        await sdk.send(ctx.platform, {
          text: `🗳️ **${question}**\n\n点击下方按钮投票！`,
          buttons: buttonRows,
        }, { to: chatId });
        console.log(`🗳️ Discord button poll created in ${chatId}`);
        return;
      }

      // Fallback: text-based poll for other platforms
      const poll = PollService.createPoll(
        chatId,
        question,
        options,
        ctx.from.id
      );

      const pollText = PollService.formatPoll(poll);
      await ctx.reply({ text: pollText });
      console.log(`🗳️ Text poll created in ${chatId}`);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.error("❌ Error in poll command:", message);
      await ctx.reply({ text: `❌ 创建投票失败: ${message}` });
    }
  },
};

export const noteCommand: CommandHandler = {
  description: "保存笔记",
  usage: "/note <笔记内容>",
  handler: async (ctx) => {
    try {
      const chatId = getChatId(ctx);
      const text = ctx.text || '';
      const content = text.split(" ").slice(1).join(" ");

      if (!content) {
        const notesText = NoteService.formatNotesList(chatId);
        await ctx.reply({ text: notesText });
        return;
      }

      const tags = NoteService.extractTags(content);
      const note = NoteService.createNote(
        chatId,
        content,
        ctx.from.id,
        tags
      );

      const response = [
        "📝 笔记已保存！",
        "",
        `📄 内容: ${content.substring(0, DISPLAY_LIMITS.SHORT_PREVIEW_LENGTH)}${content.length > DISPLAY_LIMITS.SHORT_PREVIEW_LENGTH ? "..." : ""}`,
        tags.length > 0 ? `🏷️ 标签: ${tags.join(", ")}` : "",
        "",
        "💡 使用 /note 查看所有笔记",
      ].filter(Boolean).join("\n");

      await ctx.reply({ text: response });
      console.log(`📝 Note created in ${chatId}`);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.error("❌ Error in note command:", message);
      await ctx.reply({ text: `❌ 保存笔记失败: ${message}` });
    }
  },
};

export const dmCommand: CommandHandler = {
  description: "发起私聊 [测试]",
  usage: "/dm",
  handler: async (ctx) => {
    const sdk = getSDK(ctx);
    const chatId = getChatId(ctx);

    try {
      // Use unified API to create DM channel
      if (ctx.platform === "discord") {
        const dmChannelId = await sdk.createDMChannel(ctx.platform, ctx.from.id);

        await sdk.send(ctx.platform, {
          text: "🔔 测试私聊消息！\n\n现在你可以给我发私信了，我应该能收到了！\n\n试试回复这条消息吧~",
        }, { to: dmChannelId });

        // Also send confirmation in the guild channel
        await ctx.reply({
          text: `✅ 已向你发起私聊！\n\n📬 请检查你的私信，我给你发了一条测试消息。\n\n💡 现在 bot 应该可以接收你的私信了。`,
        });

        console.log(`✅ Initiated DM to user ${ctx.from.id}`);
      } else {
        await ctx.reply({
          text: "ℹ️ 此命令目前仅支持 Discord\n\n💡 在 Discord 中使用 /dm 来测试私聊功能",
        });
      }
    } catch (error: any) {
      console.error("❌ Failed to send DM:", error.message);
      await ctx.reply({
        text: `❌ 发送私聊失败: ${error.message}`,
      });
    }
  },
};

export const scheduleCommand: CommandHandler = {
  description: "定时消息 [管理员]",
  usage: "/schedule <时间> <消息>",
  handler: async (ctx) => {
    try {
      const chatId = getChatId(ctx);
      const text = ctx.text || '';
      const args = text.split(" ").slice(1);
      const timeStr = args[0];
      const messageText = args.slice(1).join(" ");

      if (!timeStr || !messageText) {
        await ctx.reply({
          text: "❌ 参数错误\n\n用法: /schedule <时间> <消息>\n\n📝 示例:\n/schedule 2024-01-15 09:00 新年快乐！\n/schedule 1h 提醒开会",
        });
        return;
      }

      // Try parsing as datetime
      let scheduledFor = PollService.parseScheduledTime(timeStr);

      // If that fails, try parsing as duration
      if (!scheduledFor) {
        const duration = ModerationService.parseDuration(timeStr);
        if (duration) {
          scheduledFor = Date.now() + duration;
        }
      }

      if (!scheduledFor || scheduledFor < Date.now()) {
        await ctx.reply({
          text: "❌ 无效的时间格式\n\n支持格式:\n• 2024-01-15 09:00\n• 1h, 30m, 1d",
        });
        return;
      }

      const scheduled = PollService.scheduleMessage(
        chatId,
        messageText,
        scheduledFor,
        ctx.from.id
      );

      const scheduledTime = PollService.formatScheduledTime(scheduledFor);
      const response = [
        "⏰ 定时消息已设置",
        "",
        `📝 内容: ${messageText}`,
        `🕐 发送时间: ${scheduledTime}`,
        "",
        "💡 到时将自动发送到群组",
      ];

      await ctx.reply({ text: response.join("\n") });
      console.log(`⏰ Scheduled message for ${scheduledTime} in ${chatId}`);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.error("❌ Error in schedule command:", message);
      await ctx.reply({ text: `❌ 设置定时消息失败: ${message}` });
    }
  },
};

// Legacy commands (kept for compatibility)
export const buttonsCommand: CommandHandler = {
  description: "测试交互按钮",
  handler: async (ctx) => {
    try {
      await ctx.reply({
        text: "🎛️ 交互按钮测试\n\n点击按钮查看响应！",
        buttons: [[
          { text: "ℹ️ 信息", data: "info" },
          { text: "❌ 取消", data: "cancel" },
        ], [
          { text: "🆘 帮助", data: "help" },
        ]],
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.error("❌ Error in buttons command:", message);
      await ctx.reply({ text: `❌ 发送按钮测试失败: ${message}` });
    }
  },
};

export const keyboardCommand: CommandHandler = {
  description: "测试自定义键盘",
  handler: async (ctx) => {
    try {
      // Telegram-only feature
      if (ctx.platform !== "telegram") {
        await ctx.reply({
          text: "ℹ️ 此功能目前仅支持 Telegram\n⏳ 其他平台支持正在开发中...",
        });
        return;
      }

      // Note: Direct adapter access required for platform-specific feature
      // Custom keyboards are a Telegram-specific feature not available in the unified API
      const sdk = getSDK(ctx);
      const telegramAdapter = getTelegramAdapter(sdk);
      if (telegramAdapter?.sendWithKeyboard) {
        await telegramAdapter.sendWithKeyboard(ctx.from.id, "⌨️ 自定义键盘\n\n使用下方的按钮！", {
          keyboard: [
            [{ text: "👍 是" }],
            [{ text: "👎 否" }],
            [{ text: "❓ 帮助" }],
          ],
          resize: true,
          oneTime: false,
        });
      } else {
        await ctx.reply({
          text: "❌ 此适配器不支持自定义键盘",
        });
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.error("❌ Error in keyboard command:", message);
      await ctx.reply({ text: `❌ 发送键盘失败: ${message}` });
    }
  },
};

export const hideCommand: CommandHandler = {
  description: "隐藏自定义键盘",
  handler: async (ctx) => {
    try {
      // Telegram-only feature
      if (ctx.platform !== "telegram") {
        await ctx.reply({
          text: "ℹ️ 此功能目前仅支持 Telegram\n⏳ 其他平台支持正在开发中...",
        });
        return;
      }

      // Note: Direct adapter access required for platform-specific feature
      // Custom keyboards are a Telegram-specific feature not available in the unified API
      const sdk = getSDK(ctx);
      const telegramAdapter = getTelegramAdapter(sdk);
      if (telegramAdapter?.hideKeyboard) {
        await telegramAdapter.hideKeyboard(ctx.from.id, "⌨️ 键盘已隐藏！\n\n使用 /keyboard 显示键盘。");
      } else {
        await ctx.reply({ text: "❌ 不支持隐藏键盘" });
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.error("❌ Error in hide command:", message);
      await ctx.reply({ text: `❌ 隐藏键盘失败: ${message}` });
    }
  },
};

// ============================================================================
// Discord-specific Commands
// ============================================================================

/**
 * /selectmenu - Test Discord Select Menu (dropdown)
 */
export const selectMenuCommand: CommandHandler = {
  description: "测试下拉菜单 [Discord]",
  handler: async (ctx) => {
    try {
      if (ctx.platform !== "discord") {
        await ctx.reply({
          text: "ℹ️ 此功能仅支持 Discord\n\n💡 Discord 的下拉菜单可以选择多个选项。",
        });
        return;
      }

      // Note: Direct adapter access required for platform-specific feature
      // Discord select menus are a platform-specific feature not available in the unified API
      const sdk = getSDK(ctx);
      const discordAdapter = getDiscordAdapter(sdk);
      if (discordAdapter?.sendSelectMenu) {
        await discordAdapter.sendSelectMenu(ctx.from.id, {
          customId: "test_select",
          placeholder: "选择你喜欢的编程语言...",
          options: [
            { label: "TypeScript", value: "typescript", description: "JavaScript with types" },
            { label: "Python", value: "python", description: "Simple and powerful" },
            { label: "Rust", value: "rust", description: "Fast and safe" },
            { label: "Go", value: "go", description: "Simple and concurrent" },
          ],
        }, "📋 下拉菜单测试\n\n请选择你喜欢的编程语言：");

        console.log(`📋 Select menu sent to ${ctx.from.id}`);
      } else {
        await ctx.reply({
          text: "❌ 此适配器不支持下拉菜单",
        });
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.error("❌ Error in selectmenu command:", message);
      await ctx.reply({ text: `❌ 发送下拉菜单失败: ${message}` });
    }
  },
};

/**
 * /modal - Test Discord Modal (popup form)
 */
export const modalCommand: CommandHandler = {
  description: "测试模态框 [Discord]",
  handler: async (ctx) => {
    try {
      if (ctx.platform !== "discord") {
        await ctx.reply({
          text: "ℹ️ 此功能仅支持 Discord\n\n💡 Discord 的模态框可以收集用户输入。",
        });
        return;
      }

      // Note: Modal requires an interaction, not a regular message
      // We need to send a button first that triggers the modal
      await ctx.reply({
        text: "📝 模态框测试\n\n点击下方按钮打开模态框表单！",
        buttons: [[
          { text: "📋 打开表单", data: "open_modal" },
        ]],
      });

      console.log(`📋 Modal button sent to ${ctx.from.id}`);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.error("❌ Error in modal command:", message);
      await ctx.reply({ text: `❌ 发送模态框按钮失败: ${message}` });
    }
  },
};

/**
 * /mention - Test Discord Entity Select Menu (user/role/channel picker)
 */
export const mentionCommand: CommandHandler = {
  description: "测试实体选择器 [Discord]",
  handler: async (ctx) => {
    try {
      if (ctx.platform !== "discord") {
        await ctx.reply({
          text: "ℹ️ 此功能仅支持 Discord\n\n💡 Discord 的实体选择器可以选择用户、角色或频道。",
        });
        return;
      }

      // Note: Direct adapter access required for platform-specific feature
      // Discord entity select menus are a platform-specific feature not available in the unified API
      const sdk = getSDK(ctx);
      const discordAdapter = getDiscordAdapter(sdk);
      if (discordAdapter?.sendEntitySelectMenu) {
        await discordAdapter.sendEntitySelectMenu(ctx.from.id, {
          customId: "user_select",
          type: "User",
          placeholder: "选择一个用户...",
          minValues: 1,
          maxValues: 1,
        }, "👥 请选择一个用户：");

        console.log(`👥 Entity select menu sent to ${ctx.from.id}`);
      } else {
        await ctx.reply({
          text: "❌ 此适配器不支持实体选择器",
        });
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.error("❌ Error in mention command:", message);
      await ctx.reply({ text: `❌ 发送实体选择器失败: ${message}` });
    }
  },
};

/**
 * /slash - Show registered slash commands info
 */
export const slashCommand: CommandHandler = {
  description: "查看斜杠命令 [Discord]",
  handler: async (ctx) => {
    try {
      if (ctx.platform !== "discord") {
        await ctx.reply({
          text: "ℹ️ 此功能仅支持 Discord\n\n💡 Discord 的斜杠命令可以在输入框中自动补全。",
        });
        return;
      }

      const responseText = [
        "🎮 Discord 斜杠命令",
        "",
        "📝 可用命令（已在启动时自动注册）：",
        "",
        "📋 基础命令: /start, /help, /id, /info",
        "👥 管理命令: /welcome, /rules, /announce, /stats",
        "🛡️ 审核命令: /warn, /mute, /kick, /ban",
        "🛠️ 功能命令: /poll, /note, /dm",
        "🎮 交互命令: /buttons, /selectmenu, /modal, /embed",
        "",
        "🖱️ 右键菜单:",
        "   • 用户: 查看用户信息",
        "   • 消息: 引用消息, 翻译消息",
        "",
        "💡 输入 / 即可看到命令列表！",
        "⏳ 如果命令未显示，请等待几分钟让 Discord 同步。",
      ].join("\n");

      await ctx.reply({ text: responseText });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.error("❌ Error in slash command:", message);
      await ctx.reply({ text: `❌ 显示斜杠命令信息失败: ${message}` });
    }
  },
};

/**
 * /embed - Test Unified Embed (works across all platforms)
 */
export const embedCommand: CommandHandler = {
  description: "测试统一嵌入消息 (全平台)",
  handler: async (ctx) => {
    try {
      // Use unified sendEmbed from context - automatically falls back if not supported
      await ctx.sendEmbed({
        title: "📊 统一 Embed 消息测试",
        description: `这是一个跨平台统一格式的富文本消息\n\n当前平台: **${ctx.platform.toUpperCase()}**`,
        url: "https://github.com/omnichat",
        color: ctx.platform === "discord" ? PLATFORM_COLORS.DISCORD_BLURPLE : ctx.platform === "telegram" ? PLATFORM_COLORS.TELEGRAM_BLUE : PLATFORM_COLORS.SLACK_PURPLE,
        author: {
          name: ctx.from.name || `User ${ctx.from.id}`,
          url: `https://example.com/user/${ctx.from.id}`,
        },
        fields: [
          { name: "🚀 功能", value: "跨平台统一 API", inline: true },
          { name: "📦 实现", value: ctx.platform === "discord" ? "原生 Embed" : ctx.platform === "telegram" ? "HTML 格式" : "Block Kit", inline: true },
          { name: "📝 说明", value: "使用 `ctx.sendEmbed()` 方法发送统一的富文本消息，自动适配各平台格式", inline: false },
          { name: "💬 聊天类型", value: ctx.chat?.type || "private", inline: true },
          { name: "👤 用户", value: ctx.from.name || ctx.from.id, inline: true },
        ],
        footer: { text: `Omnichat Bot • ${ctx.platform}` },
        timestamp: new Date(),
      });

      console.log(`📊 Unified embed sent to ${ctx.chatId} on ${ctx.platform}`);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.error("❌ Error in embed command:", message);
      await ctx.reply({ text: `❌ 发送嵌入消息失败: ${message}` });
    }
  },
};

// ============================================================================
// Telegram Game Commands
// ============================================================================

/**
 * /game - Send a Telegram game
 * Note: Game must be registered via @BotFather first
 */
export const gameCommand: CommandHandler = {
  description: "发送游戏 [Telegram]",
  handler: async (ctx) => {
    if (ctx.platform !== "telegram") {
      await ctx.reply({
        text: "ℹ️ 此功能仅支持 Telegram\n\n💡 Telegram 游戏需要通过 @BotFather 注册。",
      });
      return;
    }

    const sdk = getSDK(ctx);
    if (!sdk.supports(ctx.platform, "advanced.games")) {
      await ctx.reply({
        text: "❌ 游戏功能未启用\n\n💡 启用方法:\n1. 发送给 @BotFather\n2. /newgame\n3. 按提示创建游戏",
      });
      return;
    }

    // Note: Direct adapter access required for platform-specific feature
    // Telegram games are a platform-specific feature not available in the unified API
    const telegramAdapter = getTelegramAdapter(sdk);
    if (!telegramAdapter?.sendGame) {
      await ctx.reply({ text: "❌ 适配器不支持游戏功能" });
      return;
    }

    try {
      // Example game short name - should be configured via @BotFather
      const gameShortName = "demo_game";

      await telegramAdapter.sendGame(ctx.chatId, gameShortName);
      console.log(`🎮 Game sent to ${ctx.chatId}`);
    } catch (error: any) {
      await ctx.reply({
        text: `❌ 发送游戏失败: ${error.message}\n\n💡 请确保已在 @BotFather 中创建游戏`,
      });
    }
  },
};

/**
 * /gameinfo - Show game high scores
 */
export const gameInfoCommand: CommandHandler = {
  description: "查看游戏排行榜 [Telegram]",
  handler: async (ctx) => {
    if (ctx.platform !== "telegram") {
      await ctx.reply({
        text: "ℹ️ 此功能仅支持 Telegram",
      });
      return;
    }

    // Note: Direct adapter access required for platform-specific feature
    // Telegram game high scores are a platform-specific feature not available in the unified API
    const sdk = getSDK(ctx);
    const telegramAdapter = getTelegramAdapter(sdk);

    if (!telegramAdapter?.getGameHighScores) {
      await ctx.reply({ text: "❌ 适配器不支持游戏排行榜" });
      return;
    }

    // Note: This requires a game message to get scores
    // For demo purposes, show info about the feature
    await ctx.reply({
      text: [
        "🎮 游戏排行榜功能",
        "",
        "📝 使用方法:",
        "1. 先发送一个游戏消息 (/game)",
        "2. 玩家点击游戏开始玩",
        "3. 点击游戏的回调按钮查看排行榜",
        "",
        "💡 排行榜会自动记录每个玩家的最高分",
      ].join("\n"),
    });
  },
};
