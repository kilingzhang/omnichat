/**
 * Universal Bot Manager
 * A multi-platform bot supporting Telegram, Discord, and more
 * Always uses multi-bot architecture (single bot is just an array of 1)
 *
 * Uses Context API for cleaner message handling
 * Uses unified Command Registry for cross-platform commands
 */

import { SDK, createAutoSaveMediaMiddleware, type BaseContext, type Adapter, PLATFORMS, PLATFORM_ICONS, BOT_LIMITS, CommandRegistry } from "@omnichat/core";
import { TelegramAdapter } from "@omnichat/telegram";
import { DiscordAdapter } from "@omnichat/discord";
import type { BotContext, BotInstance } from "./types.js";
import { hasTelegramBotInternal as checkTelegramInternal, hasDiscordClientInternal as checkDiscordInternal, hasDiscordGuildAccess } from "./types.js";
import { loadConfig } from "../../config.js";
import { getCommandMap, unifiedCommands } from "./unified-commands.js";
import { cleanCommandText, shouldProcessInGroup, setBotConfig } from "./utils/validators.js";
import { registerTelegramCommands, registerDiscordCommands } from "./utils/command-registration.js";
import { handleCallbackQuery } from "./handlers/callback-handler.js";
import { handleKeyboardButtonClick } from "./handlers/keyboard-handler.js";
import { handleDiscordInteraction } from "./handlers/discord-interaction.js";
import { TIME_MS } from "./constants.js";
import { PollService } from "./services/poll-service.js";
import { StatsService } from "./services/stats-service.js";

// ============================================================================
// Bot Manager
// ============================================================================

class UniversalBotManager {
  private bots: Map<string, BotInstance> = new Map();
  private messageCount = 0;
  private startTime = Date.now();
  private commandRegistry: CommandRegistry;
  private commands = getCommandMap(); // 兼容旧代码
  private dmChannelsEstablished = new Set<string>(); // Track users with established DM channels

  constructor() {
    // 初始化统一命令注册表
    this.commandRegistry = new CommandRegistry({
      prefix: "/",
      enableHelp: true,
    });

    // 注册所有统一命令
    this.commandRegistry.registerAll(unifiedCommands).then(results => {
      const successCount = results.filter(r => r.success).length;
      console.log(`📋 Unified Command Registry: ${successCount} commands registered`);
    });
  }

  /**
   * Initialize multiple bots from config
   */
  async initMultiBots(botsConfig: any[]): Promise<void> {
    for (const botConfig of botsConfig) {
      if (botConfig.enabled === false) {
        console.log(`⏭️  Bot ${botConfig.id} is disabled, skipping`);
        continue;
      }

      const platform = botConfig.platform || PLATFORMS.TELEGRAM;

      if (platform === PLATFORMS.TELEGRAM) {
        await this.addBot({
          id: botConfig.id,
          name: botConfig.name,
          platform: PLATFORMS.TELEGRAM,
          token: botConfig.telegram?.apiToken,
          polling: botConfig.telegram?.polling,
        });
      } else if (platform === PLATFORMS.DISCORD) {
        await this.addBot({
          id: botConfig.id,
          name: botConfig.name,
          platform: PLATFORMS.DISCORD,
          token: botConfig.discord?.botToken,
          clientId: botConfig.discord?.clientId,
          intents: botConfig.discord?.intents,
        });
      } else {
        console.warn(`⚠️  Unsupported platform: ${platform}, skipping bot ${botConfig.id}`);
      }
    }
  }

  /**
   * Add a bot instance
   */
  async addBot(config: any): Promise<void> {
    console.log(`🤖 Adding bot: ${config.id} (${config.platform})`);

    let sdk: SDK;
    let adapter: Adapter;
    let botName = config.name;

    if (config.platform === PLATFORMS.TELEGRAM) {
      sdk = new SDK({
        adapters: {
          telegram: {
            class: TelegramAdapter,
            config: {
              apiToken: config.token,
              polling: config.polling !== false,
            },
          },
        },
        storage: {
          type: "local",
          basePath: "./storage",
          autoSaveMedia: true,
          namingStrategy: "timestamp",
        },
      });

      // Add auto-save media middleware (only for Telegram)
      sdk.use(createAutoSaveMediaMiddleware({
        platforms: [PLATFORMS.TELEGRAM],
        mediaTypes: ["image", "video", "audio", "file"],
        downloadFile: true,
      }));

      await sdk.init();

      // Get bot info and set username
      const telegramAdapter = sdk.getAdapter(PLATFORMS.TELEGRAM);
      adapter = telegramAdapter!;

      if (telegramAdapter) {
        try {
          // Access underlying bot instance for platform-specific info
          // Note: This accesses internal adapter structure not exposed through public API
          // Using type guard for safer type narrowing
          if (checkTelegramInternal(telegramAdapter)) {
            const bot = telegramAdapter.bot;
            if (bot) {
              const botInfo = await bot.getMe();
              if (botInfo?.username) {
                botName = botInfo.username;
              }
            }
          }
        } catch (error) {
          console.warn(`⚠️  Could not fetch bot info for ${config.id}`);
        }
      }

      // Register Telegram commands (for auto-complete menu)
      await registerTelegramCommands(telegramAdapter);
    } else if (config.platform === PLATFORMS.DISCORD) {
      sdk = new SDK({
        adapters: {
          discord: {
            class: DiscordAdapter,
            config: {
              botToken: config.token,
              clientId: config.clientId,
              intents: config.intents || ['Guilds', 'GuildMembers', 'GuildMessages', 'DirectMessages', 'MessageContent'],
              handleInteractions: true,
            },
          },
        },
      });

      await sdk.init();

      adapter = sdk.getAdapter(PLATFORMS.DISCORD)!;

      // Get bot username and ID from Discord
      // Note: This accesses internal adapter structure not exposed through public API
      // Using type guard for safer type narrowing
      const discordInternal = checkDiscordInternal(adapter) ? adapter : null;
      if (discordInternal?.client?.user) {
        botName = discordInternal.client.user.username;
      }

      // Create bot instance early so interaction handler can reference it
      const botInstance: BotInstance = {
        id: config.id,
        name: botName,
        sdk,
        adapter,
        config,
      };

      // Register interaction handler BEFORE registering commands
      // This ensures we can respond to interactions during command registration
      if (discordInternal && typeof discordInternal.onInteraction === "function") {
        discordInternal.onInteraction(async (interaction: unknown) => {
          await handleDiscordInteraction(interaction, botInstance, this.commands);
        });
        console.log("✅ Discord interaction handler registered");
      }

      // Auto-register slash commands on startup
      await registerDiscordCommands(adapter as DiscordAdapter);

      // Store bot instance
      this.bots.set(config.id, botInstance);
    } else {
      throw new Error(`Unsupported platform: ${config.platform}`);
    }

    // For non-discord platforms, create bot instance here
    if (config.platform !== PLATFORMS.DISCORD) {
      const botInstance: BotInstance = {
        id: config.id,
        name: botName,
        sdk,
        adapter,
        config,
      };
      this.bots.set(config.id, botInstance);
    }

    // Get bot instance for further setup
    const botInstance = this.bots.get(config.id)!;

    // Set bot configuration for mention detection
    // Note: Access internal Discord client to get bot ID for mention detection
    const discordBotId = config.platform === PLATFORMS.DISCORD && checkDiscordInternal(adapter)
      ? adapter.client?.user?.id
      : undefined;
    setBotConfig(config.id, botName, discordBotId);

    // Set up context handler using Context API
    sdk.onContext(async (ctx: BaseContext) => {
      // Attach SDK to context for command handlers
      (ctx as BotContext).sdk = botInstance.sdk;
      await this.handleContext(ctx, botInstance);
    });

    const platformIcon = config.platform === PLATFORMS.DISCORD ? PLATFORM_ICONS[PLATFORMS.DISCORD] : PLATFORM_ICONS[PLATFORMS.TELEGRAM];
    const nameDisplay = config.platform === PLATFORMS.DISCORD ? botName : `@${botName}`;
    console.log(`${platformIcon} Bot ${config.id} (${nameDisplay}) added`);
    console.log("");
  }

  /**
   * Handle incoming context (Context API)
   */
  private async handleContext(ctx: BaseContext, botInstance: BotInstance): Promise<void> {
    this.messageCount++;

    const message = ctx.message;

    console.log("━━━━━━━━━━━━━━━━━━━━━━");
    console.log(`📨 [${botInstance.id}] Message #${this.messageCount}`);
    console.log("━━━━━━━━━━━━━━━━━━━━━━");
    console.log("");
    console.log("📥 Platform:", ctx.platform.toUpperCase());
    console.log("🤖 Bot:", botInstance.name);
    console.log("🤖 Bot ID:", botInstance.id);
    console.log("👤 From:", ctx.from.name || ctx.from.id);
    console.log("👤 From ID:", ctx.from.id);
    console.log("👥 Chat ID:", ctx.chatId);
    console.log("👥 Chat Type:", ctx.chat?.type || "unknown");
    console.log("📄 Type:", message?.type || "unknown");
    console.log("📝 Content:", ctx.text || ctx.media?.url || "[No content]");
    console.log("🆔 Message ID:", ctx.messageId);
    console.log("⏰ Time:", new Date(ctx.timestamp).toLocaleString());

    if (ctx.isReply && ctx.replyToId) {
      console.log("↩ Reply To:", ctx.replyToId);
    }

    // Check if media was saved
    const botCtx = ctx as BotContext;
    if (botCtx.mediaSaved) {
      console.log("💾 Media Saved:", botCtx.storageKey);
    }

    console.log("");

    const text = ctx.text ? ctx.text.trim() : "";
    const cleanText = cleanCommandText(ctx, botInstance.id);

    console.log("🔤 Original text:", text || "[no text]");
    console.log("🔤 Cleaned text:", cleanText || "[no command]");
    console.log("📦 Has Media:", ctx.media ? "Yes" : "No");
    console.log("");

    // Handle callback queries (button clicks)
    if (await handleCallbackQuery(ctx)) {
      return;
    }

    try {
      // Debug: log message type and shouldProcessInGroup result
      const shouldProcess = shouldProcessInGroup(ctx, botInstance.id);
      console.log(`🔍 shouldProcessInGroup: ${shouldProcess} (chatType=${ctx.chat?.type}, isCommand=${text.startsWith("/")})`);

      // In groups: commands always processed, non-commands need @ mention
      if (!shouldProcess) {
        console.log("⏭️  Skipping message (non-command without @ mention in group)");
        return;
      }

      // Record message stats for group chats
      if (ctx.chat?.type !== "private") {
        StatsService.recordMessage(
          ctx.chatId,
          ctx.from.id,
          ctx.from.name
        );
      }

      // Auto-establish DM channel for Discord users on first interaction (on-demand)
      // This ensures the user can send DMs to the bot later without needing /dm first
      if (ctx.platform === PLATFORMS.DISCORD && ctx.chat?.type !== "private") {
        await this.ensureDMChannel(ctx.from.id, botInstance);
      }

      // Send typing indicator before responding (Telegram only)
      if (ctx.platform === PLATFORMS.TELEGRAM) {
        try {
          await botInstance.sdk.sendChatAction(ctx.platform, ctx.from.id, "typing");
          await new Promise(resolve => setTimeout(resolve, BOT_LIMITS.TYPING_INDICATOR_DELAY_MS));
        } catch {
          // Ignore typing indicator errors
        }
      }

      // Handle custom keyboard buttons
      if (await handleKeyboardButtonClick(ctx)) {
        return;
      }

      // Command routing
      if (cleanText.startsWith("/")) {
        if (this.commands[cleanText]) {
          console.log(`📤 Command: ${cleanText}`);
          await this.commands[cleanText].handler(ctx);
        } else {
          const matchedCommand = Object.keys(this.commands).find(cmd => cleanText.startsWith(cmd + " "));
          if (matchedCommand) {
            console.log(`📤 Command: ${matchedCommand}`);
            await this.commands[matchedCommand].handler(ctx);
          } else {
            console.log(`⚠️ Unknown command: ${cleanText}`);
            await ctx.reply({
              text: `❓ 未知命令: ${cleanText}\n\n发送 /help 查看所有可用命令`,
            });
          }
        }
      } else {
        console.log("📤 Command: echo");

        // Echo the message back
        if (ctx.media?.url) {
          console.log("📎 Echoing media file...");

          const storageKey = botCtx.storageKey;
          let replyText = `Echo #${this.messageCount}`;
          if (ctx.text) {
            replyText += `: ${ctx.text}`;
          }

          if (storageKey) {
            replyText += `\n\n💾 Saved: ${storageKey}`;
          }

          // Map platform media types to unified MediaType
          const mapMediaType = (type: string): "image" | "video" | "audio" | "file" | "document" => {
            switch (type) {
              case "photo":
              case "image":
                return "image";
              case "video":
              case "animation":
                return "video";
              case "audio":
              case "voice":
                return "audio";
              case "document":
              case "file":
              case "sticker":
                return "document";
              default:
                return "document";
            }
          };

          await ctx.reply({
            mediaUrl: ctx.media.url,
            mediaType: mapMediaType(ctx.media.type),
            text: replyText,
          });

          console.log("✅ Media echo sent");
        } else {
          const reply = `[@${botInstance.name}] Echo #${this.messageCount}: ${ctx.text || "Got it!"}`;

          await ctx.reply({ text: reply });

          console.log("✅ Echo sent");
        }
      }
    } catch (error: any) {
      console.error("");
      console.error("❌ ERROR while sending message!");
      console.error("━━━━━━━━━━━━━━━━━━━━━━");
      console.error("Error Type:", error.constructor.name);
      console.error("Error Message:", error.message);
      if (error.stack) {
        console.error("Stack:", error.stack);
      }
      console.error("━━━━━━━━━━━━━━━━━━━━━━");
    }
  }

  /**
   * Ensure DM channel is established for a user (on-demand)
   * This allows the user to send DMs to the bot later
   */
  private async ensureDMChannel(userId: string, botInstance: BotInstance): Promise<void> {
    // Skip if already established
    const key = `${botInstance.id}:${userId}`;
    if (this.dmChannelsEstablished.has(key)) {
      return;
    }

    // Access Discord client for DM channel creation
    // Note: This accesses internal adapter structure for guild member lookup
    if (!hasDiscordGuildAccess(botInstance.adapter)) {
      return;
    }

    try {
      // Try to find the user in any shared guild and create DM channel
      for (const guild of botInstance.adapter.client.guilds.cache.values()) {
        const member = guild.members.cache.get(userId);
        if (member && !member.user.bot) {
          await member.user.createDM();
          this.dmChannelsEstablished.add(key);
          console.log(`📬 DM channel established for user ${userId}`);
          return;
        }
      }
    } catch {
      // User may have DMs disabled, that's okay
    }
  }

  /**
   * Get statistics
   */
  getStats(): {
    total: number;
    messages: number;
    uptime: number;
    bots: Array<{ id: string; name: string }>;
  } {
    return {
      total: this.bots.size,
      messages: this.messageCount,
      uptime: Date.now() - this.startTime,
      bots: Array.from(this.bots.values()).map(b => ({
        id: b.id,
        name: b.name,
      })),
    };
  }

  /**
   * Shutdown all bots
   */
  async shutdown(): Promise<void> {
    console.log("");
    console.log("🛑 Shutting down all bots...");
    console.log("━━━━━━━━━━━━━━━━━━━━━━");

    // Stop the scheduler
    PollService.stopScheduler();

    const stats = this.getStats();
    console.log("📊 Final Statistics:");
    console.log(`   Total Bots: ${stats.total}`);
    console.log(`   Total Messages: ${stats.messages}`);
    console.log(`   Total Uptime: ${(stats.uptime / TIME_MS.SECOND).toFixed(1)}s`);
    console.log("");

    for (const [id, bot] of this.bots.entries()) {
      try {
        await bot.sdk.destroy();
        console.log(`✅ Bot ${id} stopped`);
      } catch (error) {
        console.error(`❌ Error stopping ${id}:`, error);
      }
    }

    this.bots.clear();

    console.log("━━━━━━━━━━━━━━━━━━━━━━");
    console.log("👋 All bots stopped. Goodbye!");
    console.log("");
  }
}

// ============================================================================
// Main Application
// ============================================================================

async function main() {
  console.log("🚀 Starting Universal Bot Manager...");
  console.log("━━━━━━━━━━━━━━━━━━━━━");
  console.log("");

  const config = loadConfig();
  const manager = new UniversalBotManager();

  try {
    // Only support multi-bot configuration
    if (!config.bots || config.bots.length === 0) {
      console.error("❌ No bot configuration found!");
      console.error("");
      console.error("💡 Please set BOTS environment variable:");
      console.error("   BOTS=[{\"id\":\"telegram\",\"platform\":\"telegram\",\"name\":\"bot\",\"telegram\":{\"apiToken\":\"YOUR_TOKEN\"}}]");
      console.error("");
      console.error("💡 Example with multiple bots:");
      console.error("   BOTS=[{\"id\":\"bot1\",\"platform\":\"telegram\",\"name\":\"bot1\",\"telegram\":{\"apiToken\":\"TOKEN1\"}},{\"id\":\"bot2\",\"platform\":\"discord\",\"name\":\"bot2\",\"discord\":{\"botToken\":\"TOKEN2\",\"clientId\":\"ID\"}}]");
      console.error("");
      process.exit(1);
    }

    const bots = config.bots;
    console.log(`📦 Bot Configuration: ${bots.length} bot(s)`);
    console.log("");

    await manager.initMultiBots(bots);

    // Display capabilities
    const stats = manager.getStats();
    if (stats.total > 0) {
      console.log("━━━━━━━━━━━━━━━━━━━━━━");
      console.log("🎯 All bots are ready!");
      console.log("━━━━━━━━━━━━━━━━━━━━━━");
      console.log("");
      console.log(`📊 Active Bots: ${stats.total}`);
      stats.bots.forEach(bot => {
        console.log(`   • ${bot.id} (@${bot.name})`);
      });
      console.log("");
      console.log("💬 Waiting for messages...");
      console.log("");
      console.log("💡 Send a message to test!");
      console.log("━━━━━━━━━━━━━━━━━━━━━━");

      // Start the scheduled message scheduler
      PollService.setSendMessageCallback(async (chatId: string, text: string) => {
        // Find the first bot to send scheduled messages
        // In a real implementation, you might want to store which bot created the scheduled message
        const bots = (manager as any).bots as Map<string, BotInstance>;
        const firstBot = bots.values().next().value;
        if (firstBot) {
          try {
            await firstBot.sdk.send(firstBot.adapter.platform, { text }, { to: chatId });
          } catch (error) {
            console.error(`❌ Failed to send scheduled message to ${chatId}:`, error);
          }
        }
      });
      PollService.startScheduler();
    }
  } catch (error: any) {
    console.error("");
    console.error("❌ Initialization failed!");
    console.error("━━━━━━━━━━━━━━━━━━━━━━");
    console.error("Error Type:", error.constructor.name);
    console.error("Error Message:", error.message);
    if (error.stack) {
      console.error("Stack Trace:", error.stack);
    }
    console.error("");
    console.error("💡 Troubleshooting:");
    console.error("   1. Make sure BOTS environment variable is set correctly");
    console.error("   2. Check if token(s) are correct");
    console.error("   3. Check if bot(s) are enabled in platform developer portal");
    console.error("   4. Check bot permissions");
    console.error("   5. Check network connection");
    console.error("━━━━━━━━━━━━━━━━━━━━━━");
    process.exit(1);
  }

  // Graceful shutdown
  const cleanup = async () => {
    await manager.shutdown();
    process.exit(0);
  };

  process.on("SIGINT", cleanup);
  process.on("SIGTERM", cleanup);
}

main().catch((error) => {
  console.error("");
  console.error("💥 Fatal error during initialization!");
  console.error("━━━━━━━━━━━━━━━━━━━━━━");
  console.error("Error:", error);
  if (error instanceof Error) {
    console.error("Message:", error.message);
    console.error("Stack:", error.stack);
  }
  console.error("━━━━━━━━━━━━━━━━━━━━━━");
  console.error("");
  process.exit(1);
});
