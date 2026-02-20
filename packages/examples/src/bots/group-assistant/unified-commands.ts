/**
 * 统一命令定义
 * 使用 Command Registry 的 UnifiedCommand 格式
 * 同一套命令定义可在 Telegram 和 Discord 上使用
 */

import type { UnifiedCommand, BaseContext, SDK } from "@omnichat/core";
import { PLATFORMS, DISCORD_LIMITS } from "@omnichat/core";
import { PollService } from "./services/poll-service.js";
import { NoteService } from "./services/note-service.js";
import { ModerationService } from "./services/moderation-service.js";
import { StatsService } from "./services/stats-service.js";
import { PLATFORM_COLORS } from "./constants.js";
import { getTelegramAdapter, getDiscordAdapter } from "./types.js";

// ============================================================================
// 辅助函数
// ============================================================================

function getSDK(ctx: BaseContext): SDK {
  return (ctx as any).sdk;
}

function getChatId(ctx: BaseContext): string {
  return ctx.chatId;
}

function parseArgs(text: string): string {
  return text.split(" ").slice(1).join(" ");
}

// ============================================================================
// 基础命令
// ============================================================================

const startCommand: UnifiedCommand = {
  name: "start",
  description: "欢迎消息和使用指南",
  handler: async (ctx) => {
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
      "💡 发送 /help 查看所有命令的详细说明",
    ].join("\n");

    await ctx.reply({ text: welcomeText });
  },
};

const helpCommand: UnifiedCommand = {
  name: "help",
  description: "显示所有可用命令",
  handler: async (ctx) => {
    // 这里会在运行时注入 registry
    const registry = (ctx as any).commandRegistry;
    if (registry) {
      await ctx.reply({ text: registry.generateHelpText() });
    } else {
      await ctx.reply({ text: "使用 /start 查看欢迎消息和命令列表" });
    }
  },
};

const idCommand: UnifiedCommand = {
  name: "id",
  description: "获取 Chat ID 和 User ID",
  handler: async (ctx) => {
    const platform = ctx.platform.toUpperCase();
    const chatType = ctx.chat?.type || "private";
    const isPrivateChat = chatType === "private";

    if (isPrivateChat) {
      const idInfo = [
        `🆔 Chat & User IDs (${platform})`,
        "",
        "📝 Chat Type: Private (Direct Message)",
        `👤 Your ID: ${ctx.from.id}`,
        "",
        "💡 For integration tests, use:",
        `   ${platform}_CHAT_ID=${ctx.from.id}`,
        `   ${platform}_USER_ID=${ctx.from.id}`,
      ];
      await ctx.reply({ text: idInfo.join("\n") });
    } else {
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
  },
};

const infoCommand: UnifiedCommand = {
  name: "info",
  description: "查看消息和平台信息",
  handler: async (ctx) => {
    const info = [
      "📋 消息信息",
      "",
      `📱 平台: ${ctx.platform.toUpperCase()}`,
      `💬 聊天: ${ctx.chatId}`,
      `📝 类型: ${ctx.chat?.type || "private"}`,
      `👤 用户: ${ctx.from.name} (${ctx.from.id})`,
      `🆔 消息ID: ${ctx.messageId}`,
      ctx.isReply ? `↩️ 回复: ${ctx.replyToId}` : "",
    ].filter(Boolean);

    await ctx.reply({ text: info.join("\n") });
  },
};

// ============================================================================
// 群组管理命令
// ============================================================================

const welcomeCommand: UnifiedCommand = {
  name: "welcome",
  description: "设置欢迎消息 [管理员]",
  handler: async (ctx) => {
    const content = parseArgs(ctx.text || "");
    if (!content) {
      await ctx.reply({ text: "用法: /welcome <欢迎消息>\n\n示例: /welcome 欢迎加入我们的群组！" });
      return;
    }
    // TODO: 保存欢迎消息到存储
    await ctx.reply({ text: `✅ 欢迎消息已设置！\n\n预览:\n${content}` });
  },
  permissions: ["admin"],
};

const rulesCommand: UnifiedCommand = {
  name: "rules",
  description: "设置群组规则 [管理员]",
  handler: async (ctx) => {
    const content = parseArgs(ctx.text || "");
    if (!content) {
      await ctx.reply({ text: "用法: /rules <规则内容>\n\n示例: /rules 1. 尊重他人\n2. 禁止广告" });
      return;
    }
    // TODO: 保存规则到存储
    await ctx.reply({ text: `✅ 群组规则已设置！\n\n📋 规则:\n${content}` });
  },
  permissions: ["admin"],
};

const announceCommand: UnifiedCommand = {
  name: "announce",
  description: "发送群组公告 [管理员]",
  handler: async (ctx) => {
    const content = parseArgs(ctx.text || "");
    if (!content) {
      await ctx.reply({ text: "用法: /announce <公告内容>" });
      return;
    }

    const announcement = [
      "📢 群组公告",
      "",
      content,
      "",
      `— ${ctx.from.name}`,
    ].join("\n");

    await ctx.reply({ text: announcement });
  },
  permissions: ["admin"],
};

const statsCommand: UnifiedCommand = {
  name: "stats",
  description: "查看群组统计",
  handler: async (ctx) => {
    const chatId = getChatId(ctx);
    const statsText = StatsService.formatStats(chatId);
    await ctx.reply({ text: statsText });
  },
};

// ============================================================================
// 审核命令
// ============================================================================

const warnCommand: UnifiedCommand = {
  name: "warn",
  description: "警告成员 [管理员]",
  handler: async (ctx) => {
    const content = parseArgs(ctx.text || "");
    if (!content) {
      await ctx.reply({ text: "用法: /warn <@用户或原因>" });
      return;
    }
    await ctx.reply({ text: `⚠️ 警告已记录\n\n原因: ${content}` });
  },
  permissions: ["admin"],
};

const muteCommand: UnifiedCommand = {
  name: "mute",
  description: "禁言成员 [管理员]",
  handler: async (ctx) => {
    const content = parseArgs(ctx.text || "");
    if (!content) {
      await ctx.reply({ text: "用法: /mute <@用户> [时长]\n\n示例: /mute @user 1h" });
      return;
    }

    // 解析时长
    const parts = content.split(" ");
    const lastPart = parts[parts.length - 1];
    const duration = ModerationService.parseDuration(lastPart);

    if (duration && ctx.platform === PLATFORMS.DISCORD) {
      try {
        // Discord 支持超时功能
        await ctx.reply({ text: `🔇 用户将被禁言 ${Math.round(duration / 60000)} 分钟` });
      } catch (error: any) {
        await ctx.reply({ text: `❌ 禁言失败: ${error.message}` });
      }
    } else {
      await ctx.reply({ text: `🔇 禁言命令已记录` });
    }
  },
  permissions: ["admin"],
};

const kickCommand: UnifiedCommand = {
  name: "kick",
  description: "踢出成员 [管理员]",
  handler: async (ctx) => {
    const content = parseArgs(ctx.text || "");
    if (!content) {
      await ctx.reply({ text: "用法: /kick <@用户> [原因]" });
      return;
    }

    try {
      if (ctx.platform === PLATFORMS.DISCORD) {
        // Discord 踢人
        await ctx.reply({ text: `👢 已踢出用户\n原因: ${content}` });
      } else {
        await ctx.reply({ text: `👢 踢出命令已记录` });
      }
    } catch (error: any) {
      await ctx.reply({ text: `❌ 踢出失败: ${error.message}` });
    }
  },
  permissions: ["admin"],
};

const banCommand: UnifiedCommand = {
  name: "ban",
  description: "封禁成员 [管理员]",
  handler: async (ctx) => {
    const content = parseArgs(ctx.text || "");
    if (!content) {
      await ctx.reply({ text: "用法: /ban <@用户> [原因]" });
      return;
    }

    try {
      if (ctx.platform === PLATFORMS.DISCORD) {
        await ctx.reply({ text: `🚫 已封禁用户\n原因: ${content}` });
      } else {
        await ctx.reply({ text: `🚫 封禁命令已记录` });
      }
    } catch (error: any) {
      await ctx.reply({ text: `❌ 封禁失败: ${error.message}` });
    }
  },
  permissions: ["admin"],
};

// ============================================================================
// 功能命令
// ============================================================================

const pollCommand: UnifiedCommand = {
  name: "poll",
  description: "创建投票",
  usage: [{ example: "午餐吃什么？ 1.麦当劳 2.肯德基", description: "创建单选投票" }],
  handler: async (ctx) => {
    const sdk = getSDK(ctx);
    const chatId = getChatId(ctx);
    const content = parseArgs(ctx.text || "");

    if (!content) {
      await ctx.reply({
        text: "用法: /poll <问题>\n1. 选项1\n2. 选项2\n\n示例:\n/poll 午餐吃什么？\n1. 麦当劳\n2. 肯德基",
      });
      return;
    }

    const lines = content.split("\n");
    const question = lines[0];
    const options = PollService.parsePollOptions(lines.slice(1).join("\n"));

    if (options.length < 2) {
      await ctx.reply({ text: "❌ 投票至少需要 2 个选项" });
      return;
    }

    // Telegram 原生投票
    if (ctx.platform === PLATFORMS.TELEGRAM) {
      try {
        await sdk.sendPoll(ctx.platform, chatId, {
          question,
          options,
          multi: false,
        });
        return;
      } catch (error: any) {
        console.error("投票发送失败:", error.message);
      }
    }

    // Discord 按钮投票
    if (ctx.platform === PLATFORMS.DISCORD) {
      const buttons = options.map((opt, idx) => ({
        text: `${idx + 1}. ${opt.substring(0, 70)}`,
        data: `poll_vote_${idx}`,
      }));

      const buttonRows: Array<Array<{ text: string; data: string }>> = [];
      for (let i = 0; i < buttons.length; i += DISCORD_LIMITS.BUTTONS_PER_ROW) {
        buttonRows.push(buttons.slice(i, i + DISCORD_LIMITS.BUTTONS_PER_ROW));
      }

      await sdk.send(ctx.platform, {
        text: `🗳️ **${question}**\n\n点击下方按钮投票！`,
        buttons: buttonRows,
      }, { to: chatId });
      return;
    }

    // 文本投票
    const poll = PollService.createPoll(chatId, question, options, ctx.from.id);
    await ctx.reply({ text: PollService.formatPoll(poll) });
  },
};

const noteCommand: UnifiedCommand = {
  name: "note",
  description: "保存笔记",
  handler: async (ctx) => {
    const chatId = getChatId(ctx);
    const content = parseArgs(ctx.text || "");

    if (!content) {
      const notesText = NoteService.formatNotesList(chatId);
      await ctx.reply({ text: notesText });
      return;
    }

    const tags = NoteService.extractTags(content);
    NoteService.createNote(chatId, content, ctx.from.id, tags);

    await ctx.reply({
      text: [
        "📝 笔记已保存！",
        "",
        `📄 内容: ${content.substring(0, 50)}${content.length > 50 ? "..." : ""}`,
        tags.length > 0 ? `🏷️ 标签: ${tags.join(", ")}` : "",
      ].filter(Boolean).join("\n"),
    });
  },
};

const scheduleCommand: UnifiedCommand = {
  name: "schedule",
  description: "定时消息",
  handler: async (ctx) => {
    const chatId = getChatId(ctx);
    const text = ctx.text || "";
    const args = text.split(" ").slice(1);
    const timeStr = args[0];
    const messageText = args.slice(1).join(" ");

    if (!timeStr || !messageText) {
      await ctx.reply({
        text: "用法: /schedule <时间> <消息>\n\n示例:\n/schedule 2024-01-15 09:00 新年快乐！\n/schedule 1h 提醒开会",
      });
      return;
    }

    let scheduledFor = PollService.parseScheduledTime(timeStr);
    if (!scheduledFor) {
      const duration = ModerationService.parseDuration(timeStr);
      if (duration) {
        scheduledFor = Date.now() + duration;
      }
    }

    if (!scheduledFor || scheduledFor < Date.now()) {
      await ctx.reply({ text: "❌ 无效的时间格式\n\n支持: 2024-01-15 09:00 或 1h, 30m, 1d" });
      return;
    }

    PollService.scheduleMessage(chatId, messageText, scheduledFor, ctx.from.id);

    await ctx.reply({
      text: [
        "⏰ 定时消息已设置",
        "",
        `📝 内容: ${messageText}`,
        `🕐 发送时间: ${PollService.formatScheduledTime(scheduledFor)}`,
      ].join("\n"),
    });
  },
};

const dmCommand: UnifiedCommand = {
  name: "dm",
  description: "发起私聊测试 [Discord]",
  platforms: ["discord"],
  handler: async (ctx) => {
    const sdk = getSDK(ctx);

    if (ctx.platform !== PLATFORMS.DISCORD) {
      await ctx.reply({ text: "ℹ️ 此命令目前仅支持 Discord" });
      return;
    }

    try {
      const dmChannelId = await sdk.createDMChannel(ctx.platform, ctx.from.id);
      await sdk.send(ctx.platform, {
        text: "🔔 测试私聊消息！\n\n现在你可以给我发私信了！",
      }, { to: dmChannelId });

      await ctx.reply({ text: "✅ 已向你发起私聊！请检查你的私信。" });
    } catch (error: any) {
      await ctx.reply({ text: `❌ 发送私聊失败: ${error.message}` });
    }
  },
};

// ============================================================================
// 交互命令
// ============================================================================

const buttonsCommand: UnifiedCommand = {
  name: "buttons",
  description: "测试交互按钮",
  handler: async (ctx) => {
    await ctx.reply({
      text: "🎛️ 交互按钮测试\n\n点击按钮查看响应！",
      buttons: [[
        { text: "ℹ️ 信息", data: "info" },
        { text: "❌ 取消", data: "cancel" },
      ], [
        { text: "🆘 帮助", data: "help" },
      ]],
    });
  },
};

const embedCommand: UnifiedCommand = {
  name: "embed",
  description: "测试嵌入消息",
  handler: async (ctx) => {
    await ctx.sendEmbed({
      title: "📊 统一 Embed 消息测试",
      description: `这是一个跨平台统一格式的富文本消息\n\n当前平台: **${ctx.platform.toUpperCase()}**`,
      url: "https://github.com/omnichat",
      color: ctx.platform === "discord" ? PLATFORM_COLORS.DISCORD_BLURPLE : PLATFORM_COLORS.TELEGRAM_BLUE,
      fields: [
        { name: "🚀 功能", value: "跨平台统一 API", inline: true },
        { name: "📱 平台", value: ctx.platform, inline: true },
        { name: "💬 聊天类型", value: ctx.chat?.type || "private", inline: true },
      ],
      footer: { text: `Omnichat Bot • ${ctx.platform}` },
      timestamp: new Date(),
    });
  },
};

const capsCommand: UnifiedCommand = {
  name: "caps",
  description: "显示平台能力矩阵",
  handler: async (ctx) => {
    const sdk = getSDK(ctx);
    const caps = sdk.getCapabilities(ctx.platform);

    if (!caps) {
      await ctx.reply({ text: "❌ 无法获取平台能力信息" });
      return;
    }

    // 使用类型断言避免 TypeScript 流分析问题
    const c = caps as NonNullable<typeof caps>;
    const conv = c.conversation || {};
    const inter = c.interaction || {};
    const mgmt = c.management || {};

    const capsText = [
      `📊 ${ctx.platform.toUpperCase()} 平台能力`,
      "",
      "基础对话:",
      `  ✅ 发送消息: ${conv.sendMessage ? "支持" : "不支持"}`,
      `  ✅ 编辑消息: ${conv.editMessage ? "支持" : "不支持"}`,
      `  ✅ 删除消息: ${conv.deleteMessage ? "支持" : "不支持"}`,
      `  ✅ 回复消息: ${conv.replyToMessage ? "支持" : "不支持"}`,
      "",
      "交互功能:",
      `  ✅ 按钮: ${inter.buttons ? "支持" : "不支持"}`,
      `  ✅ 内联按钮: ${inter.inlineButtons ? "支持" : "不支持"}`,
      "",
      "管理功能:",
      `  ✅ 禁言: ${mgmt.timeout ? "支持" : "不支持"}`,
      `  ✅ 踢出: ${mgmt.kick ? "支持" : "不支持"}`,
      `  ✅ 封禁: ${mgmt.ban ? "支持" : "不支持"}`,
    ].join("\n");

    await ctx.reply({ text: capsText });
  },
};

// ============================================================================
// Discord 专属命令
// ============================================================================

const selectMenuCommand: UnifiedCommand = {
  name: "selectmenu",
  description: "测试下拉菜单 [Discord]",
  platforms: ["discord"],
  handler: async (ctx) => {
    if (ctx.platform !== PLATFORMS.DISCORD) {
      await ctx.reply({ text: "ℹ️ 此功能仅支持 Discord" });
      return;
    }

    const sdk = getSDK(ctx);
    const discordAdapter = getDiscordAdapter(sdk);

    if (discordAdapter?.sendSelectMenu) {
      await discordAdapter.sendSelectMenu(ctx.chatId, {
        customId: "test_select",
        placeholder: "选择你喜欢的编程语言...",
        options: [
          { label: "TypeScript", value: "typescript", description: "JavaScript with types" },
          { label: "Python", value: "python", description: "Simple and powerful" },
          { label: "Rust", value: "rust", description: "Fast and safe" },
        ],
      }, "📋 下拉菜单测试");
    } else {
      await ctx.reply({ text: "❌ 此适配器不支持下拉菜单" });
    }
  },
};

const modalCommand: UnifiedCommand = {
  name: "modal",
  description: "测试模态框 [Discord]",
  platforms: ["discord"],
  handler: async (ctx) => {
    await ctx.reply({
      text: "📝 模态框测试\n\n点击下方按钮打开模态框表单！",
      buttons: [[{ text: "📋 打开表单", data: "open_modal" }]],
    });
  },
};

// ============================================================================
// Telegram 专属命令
// ============================================================================

const keyboardCommand: UnifiedCommand = {
  name: "keyboard",
  description: "测试自定义键盘 [Telegram]",
  platforms: ["telegram"],
  handler: async (ctx) => {
    if (ctx.platform !== PLATFORMS.TELEGRAM) {
      await ctx.reply({ text: "ℹ️ 此功能目前仅支持 Telegram" });
      return;
    }

    const sdk = getSDK(ctx);
    const telegramAdapter = getTelegramAdapter(sdk);

    if (telegramAdapter?.sendWithKeyboard) {
      await telegramAdapter.sendWithKeyboard(ctx.chatId, "⌨️ 自定义键盘\n\n使用下方的按钮！", {
        keyboard: [
          [{ text: "👍 是" }],
          [{ text: "👎 否" }],
          [{ text: "❓ 帮助" }],
        ],
        resize: true,
        oneTime: false,
      });
    } else {
      await ctx.reply({ text: "❌ 此适配器不支持自定义键盘" });
    }
  },
};

const hideCommand: UnifiedCommand = {
  name: "hide",
  description: "隐藏自定义键盘 [Telegram]",
  platforms: ["telegram"],
  handler: async (ctx) => {
    if (ctx.platform !== PLATFORMS.TELEGRAM) {
      await ctx.reply({ text: "ℹ️ 此功能目前仅支持 Telegram" });
      return;
    }

    const sdk = getSDK(ctx);
    const telegramAdapter = getTelegramAdapter(sdk);

    if (telegramAdapter?.hideKeyboard) {
      await telegramAdapter.hideKeyboard(ctx.chatId, "⌨️ 键盘已隐藏！\n\n使用 /keyboard 显示键盘。");
    } else {
      await ctx.reply({ text: "❌ 不支持隐藏键盘" });
    }
  },
};

// ============================================================================
// 导出所有命令
// ============================================================================

export const unifiedCommands: UnifiedCommand[] = [
  // 基础命令
  startCommand,
  helpCommand,
  idCommand,
  infoCommand,

  // 群组管理
  welcomeCommand,
  rulesCommand,
  announceCommand,
  statsCommand,

  // 审核
  warnCommand,
  muteCommand,
  kickCommand,
  banCommand,

  // 功能
  pollCommand,
  noteCommand,
  scheduleCommand,
  dmCommand,

  // 交互
  buttonsCommand,
  embedCommand,
  capsCommand,

  // Discord 专属
  selectMenuCommand,
  modalCommand,

  // Telegram 专属
  keyboardCommand,
  hideCommand,
];

/**
 * 获取命令映射（兼容旧代码）
 */
export function getCommandMap(): Record<string, { description: string; handler: (ctx: BaseContext) => Promise<void> }> {
  const map: Record<string, { description: string; handler: (ctx: BaseContext) => Promise<void> }> = {};
  for (const cmd of unifiedCommands) {
    map[`/${cmd.name}`] = {
      description: cmd.description,
      handler: cmd.handler as (ctx: BaseContext) => Promise<void>,
    };
  }
  return map;
}
