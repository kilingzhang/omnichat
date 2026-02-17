/**
 * Context-Based Bot Example
 *
 * This example demonstrates the new Context API which provides:
 * - Unified message context abstraction
 * - Platform-specific extensions (ctx.telegram, ctx.discord)
 * - Cleaner, more intuitive API
 *
 * Compare this with the traditional adapter-based approach to see the difference.
 */

import {
  SDK,
  createContext,
  registerPlatformContexts,
  type OmnichatContext,
  type BaseContext,
  type Message,
  type FullAdapter,
  PLATFORM_ICONS,
} from "@omnichat/core";
import { TelegramAdapter } from "@omnichat/telegram";
import { DiscordAdapter } from "@omnichat/discord";

// Register platform context creators
// This enables ctx.telegram and ctx.discord extensions
registerPlatformContexts();

// ============================================================================
// Type Guards for Platform Contexts
// ============================================================================

/**
 * Check if context has Telegram extension
 */
function hasTelegramExtension(ctx: BaseContext): ctx is OmnichatContext & { telegram: NonNullable<OmnichatContext["telegram"]> } {
  return ctx.platform === "telegram" && "telegram" in ctx && (ctx as OmnichatContext).telegram !== undefined;
}

/**
 * Check if context has Discord extension
 */
function hasDiscordExtension(ctx: BaseContext): ctx is OmnichatContext & { discord: NonNullable<OmnichatContext["discord"]> } {
  return ctx.platform === "discord" && "discord" in ctx && (ctx as OmnichatContext).discord !== undefined;
}

// ============================================================================
// Context-Based Handler Examples
// ============================================================================

/**
 * Example 1: Universal handler using base context methods
 * Works on all platforms with identical code
 */
async function handleUniversalCommand(ctx: BaseContext): Promise<void> {
  console.log(`[${ctx.platform}] Message from ${ctx.from.name}: ${ctx.text}`);

  // These methods work on ALL platforms
  await ctx.reply({ text: `Hello ${ctx.from.name}! You said: ${ctx.text}` });
  await ctx.react("👋");
}

/**
 * Example 2: Platform-specific handler with extensions
 * Uses ctx.telegram for Telegram-only features
 * Uses ctx.discord for Discord-only features
 */
async function handlePlatformSpecific(ctx: OmnichatContext): Promise<void> {
  // Check platform using type guards
  if (hasTelegramExtension(ctx)) {
    console.log("Handling Telegram context with extensions");

    // Access Telegram-specific properties
    if (ctx.telegram.callbackQuery) {
      // Answer callback query (Telegram only)
      await ctx.telegram.answerCallbackQuery("Got it!", false);
    }

    if (ctx.telegram.inlineQuery) {
      console.log("Inline query:", ctx.telegram.inlineQuery.query);
    }

    // Send a dice (Telegram only)
    await ctx.telegram.sendDice("🎲");
  }

  if (hasDiscordExtension(ctx)) {
    console.log("Handling Discord context with extensions");

    // Access Discord-specific properties
    if (ctx.discord.thread) {
      console.log("Message is in thread:", ctx.discord.thread.name);
    }

    if (ctx.discord.interaction) {
      console.log("Slash command:", ctx.discord.interaction.commandName);
    }

    // Pin the message (Discord only)
    await ctx.discord.pin();

    // Send an embed (Discord only)
    await ctx.discord.sendEmbed({
      title: "Discord Embed",
      description: "This is a Discord-specific embed",
      color: 0x5865F2,
    });
  }
}

/**
 * Example 3: Context-based command router
 * Clean command handling with context methods
 */
class ContextCommandRouter {
  private commands = new Map<string, (ctx: BaseContext) => Promise<void>>();

  register(name: string, handler: (ctx: BaseContext) => Promise<void>): void {
    this.commands.set(name, handler);
  }

  async handle(ctx: BaseContext): Promise<boolean> {
    const text = ctx.text?.trim() || "";
    if (!text.startsWith("/")) return false;

    const [cmd] = text.slice(1).split(" ");
    const handler = this.commands.get(cmd);

    if (handler) {
      await handler(ctx);
      return true;
    }
    return false;
  }
}

// ============================================================================
// Complete Bot Example
// ============================================================================

class ContextBot {
  private sdk!: SDK;
  private router = new ContextCommandRouter();

  constructor() {
    // Register commands
    this.router.register("start", this.handleStart.bind(this));
    this.router.register("id", this.handleId.bind(this));
    this.router.register("help", this.handleHelp.bind(this));
    this.router.register("dice", this.handleDice.bind(this));
    this.router.register("embed", this.handleEmbed.bind(this));
    this.router.register("roles", this.handleRoles.bind(this));
    this.router.register("thread", this.handleThread.bind(this));
  }

  async init(config: { telegram?: { token: string }; discord?: { token: string; clientId?: string } }): Promise<void> {
    const adapters: Record<string, { class: typeof TelegramAdapter | typeof DiscordAdapter; config: Record<string, unknown> }> = {};

    if (config.telegram) {
      adapters.telegram = {
        class: TelegramAdapter,
        config: { apiToken: config.telegram.token, polling: true },
      };
    }

    if (config.discord) {
      adapters.discord = {
        class: DiscordAdapter,
        config: {
          botToken: config.discord.token,
          clientId: config.discord.clientId,
          handleInteractions: true,
        },
      };
    }

    this.sdk = new SDK({ adapters });
    await this.sdk.init();

    // Register context handler using Context API
    this.sdk.onContext(async (ctx: BaseContext) => {
      await this.handleContext(ctx);
    });

    console.log("✅ Context bot initialized");
  }

  /**
   * Main context handler using Context API
   */
  private async handleContext(ctx: BaseContext): Promise<void> {
    console.log(`📨 [${ctx.platform}] ${ctx.from.name}: ${ctx.text}`);

    try {
      // Try to handle as command first
      const handled = await this.router.handle(ctx);
      if (handled) return;

      // Echo non-command messages
      await this.echoMessage(ctx);
    } catch (error) {
      console.error("Error handling message:", error);
      await ctx.reply({ text: "❌ An error occurred" });
    }
  }

  // Command Handlers

  private async handleStart(ctx: BaseContext): Promise<void> {
    const platformIcon = PLATFORM_ICONS[ctx.platform as keyof typeof PLATFORM_ICONS] || "🤖";

    await ctx.reply({
      text: [
        `${platformIcon} Welcome to Context Bot!`,
        "",
        "This bot demonstrates the new Context API:",
        "• ctx.reply() - Reply to messages",
        "• ctx.react() - Add reactions",
        "• ctx.telegram - Telegram extensions",
        "• ctx.discord - Discord extensions",
        "",
        "Commands:",
        "/start - Show this message",
        "/id - Get chat/user IDs",
        "/help - Show help",
        "/dice - Roll a dice (Telegram)",
        "/embed - Send embed (Discord)",
        "/roles - Manage roles (Discord)",
        "/thread - Create thread (Discord)",
      ].join("\n"),
    });
  }

  private async handleId(ctx: BaseContext): Promise<void> {
    await ctx.reply({
      text: [
        "📋 ID Information",
        "",
        `Platform: ${ctx.platform}`,
        `Message ID: ${ctx.messageId}`,
        `Chat ID: ${ctx.chatId}`,
        `User ID: ${ctx.from.id}`,
        `User Name: ${ctx.from.name}`,
      ].join("\n"),
    });
  }

  private async handleHelp(ctx: BaseContext): Promise<void> {
    await ctx.reply({
      text: [
        "📖 Help",
        "",
        "This bot uses the Context API for cleaner code:",
        "",
        "Universal methods (all platforms):",
        "• ctx.reply(content)",
        "• ctx.edit(content)",
        "• ctx.delete()",
        "• ctx.react(emoji)",
        "• ctx.typing()",
        "• ctx.sendText(text)",
        "• ctx.sendPhoto(url, caption)",
        "",
        "Telegram extensions (ctx.telegram):",
        "• answerCallbackQuery()",
        "• editInlineKeyboard()",
        "• editCaption()",
        "• sendDice()",
        "",
        "Discord extensions (ctx.discord):",
        "• addRoles() / removeRoles()",
        "• createThread()",
        "• sendEmbed()",
        "• pin() / unpin()",
      ].join("\n"),
    });
  }

  private async handleDice(ctx: BaseContext): Promise<void> {
    // Check if Telegram context using type guard
    if (!hasTelegramExtension(ctx)) {
      await ctx.reply({ text: "🎲 Dice is only available on Telegram!" });
      return;
    }

    // Use Telegram extension
    const result = await ctx.telegram.sendDice("🎲");
    await ctx.reply({ text: `You rolled! Message ID: ${result.messageId}` });
  }

  private async handleEmbed(ctx: BaseContext): Promise<void> {
    // Check if Discord context using type guard
    if (!hasDiscordExtension(ctx)) {
      await ctx.reply({ text: "📊 Embeds are only available on Discord!" });
      return;
    }

    // Use Discord extension
    await ctx.discord.sendEmbed({
      title: "📊 Context Bot Embed",
      description: "This embed was sent using the Discord context extension!",
      color: 0x5865F2,
      fields: [
        { name: "Platform", value: ctx.platform, inline: true },
        { name: "User", value: ctx.from.name, inline: true },
        { name: "Chat", value: ctx.chatId, inline: true },
      ],
      footer: { text: "Powered by Omnichat Context API" },
      timestamp: new Date().toISOString(),
    });
  }

  private async handleRoles(ctx: BaseContext): Promise<void> {
    if (!hasDiscordExtension(ctx)) {
      await ctx.reply({ text: "🏷️ Role management is only available on Discord!" });
      return;
    }

    await ctx.reply({
      text: [
        "🏷️ Role Management",
        "",
        "Available commands:",
        "/roles add <role_id> - Add a role",
        "/roles remove <role_id> - Remove a role",
        "",
        "Example:",
        "/roles add 123456789012345678",
      ].join("\n"),
    });

    // Note: To actually add roles, you would parse the command
    // and call ctx.discord.addRoles([roleId])
  }

  private async handleThread(ctx: BaseContext): Promise<void> {
    if (!hasDiscordExtension(ctx)) {
      await ctx.reply({ text: "🧵 Threads are only available on Discord!" });
      return;
    }

    // Create a thread from the current message
    const thread = await ctx.discord.createThread("Discussion Thread");
    await ctx.reply({ text: `✅ Thread created: ${thread.name} (ID: ${thread.id})` });
  }

  private async echoMessage(ctx: BaseContext): Promise<void> {
    // Show typing indicator
    await ctx.typing();

    // Small delay for realism
    await new Promise(resolve => setTimeout(resolve, 500));

    // Echo with context info
    const reply = [
      `📢 Echo from ${PLATFORM_ICONS[ctx.platform as keyof typeof PLATFORM_ICONS] || "🤖"} ${ctx.platform}`,
      "",
      `You said: "${ctx.text}"`,
      "",
      `📍 Chat: ${ctx.chatId}`,
      `👤 From: ${ctx.from.name} (${ctx.from.id})`,
    ].join("\n");

    await ctx.reply({ text: reply });
  }

  async destroy(): Promise<void> {
    await this.sdk?.destroy();
  }
}

// ============================================================================
// Usage Example
// ============================================================================

/**
 * How to run:
 *
 * 1. Set environment variables:
 *    export TELEGRAM_BOT_TOKEN="your-telegram-token"
 *    export DISCORD_BOT_TOKEN="your-discord-token"
 *    export DISCORD_CLIENT_ID="your-discord-client-id"
 *
 * 2. Run the bot:
 *    npx tsx packages/examples/src/bots/context-bot/index.ts
 */
async function main() {
  console.log("🚀 Starting Context Bot...");
  console.log("");

  const bot = new ContextBot();

  // Configure with your tokens
  const config: {
    telegram?: { token: string };
    discord?: { token: string; clientId?: string };
  } = {};

  if (process.env.TELEGRAM_BOT_TOKEN) {
    config.telegram = { token: process.env.TELEGRAM_BOT_TOKEN };
    console.log("📱 Telegram configured");
  }

  if (process.env.DISCORD_BOT_TOKEN) {
    config.discord = {
      token: process.env.DISCORD_BOT_TOKEN,
      clientId: process.env.DISCORD_CLIENT_ID,
    };
    console.log("🎮 Discord configured");
  }

  if (!config.telegram && !config.discord) {
    console.error("❌ No platform configured!");
    console.error("");
    console.error("Set environment variables:");
    console.error("  TELEGRAM_BOT_TOKEN=xxx");
    console.error("  DISCORD_BOT_TOKEN=xxx");
    console.error("  DISCORD_CLIENT_ID=xxx");
    process.exit(1);
  }

  try {
    await bot.init(config);
    console.log("");
    console.log("✅ Bot is running!");
    console.log("💬 Send a message to test");
    console.log("");
  } catch (error) {
    console.error("❌ Failed to start bot:", error);
    process.exit(1);
  }

  // Graceful shutdown
  const shutdown = async () => {
    console.log("\n🛑 Shutting down...");
    await bot.destroy();
    process.exit(0);
  };

  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

// Export for use as module
export { ContextBot, ContextCommandRouter, handleUniversalCommand, handlePlatformSpecific, hasTelegramExtension, hasDiscordExtension };

// Run if executed directly
main().catch(console.error);
