/**
 * Callback Query Handler
 * Handles button clicks from inline keyboards and Discord interactions
 */

import type { BaseContext } from "@omnichat/core";
import { DISCORD_LIMITS } from "@omnichat/core";
import type { ButtonCallbackData } from "../types.js";
import { getSDK, getDiscordAdapter, getTelegramAdapter, getRawInteraction } from "../types.js";

/**
 * Handle callback query (button click) - Context API version
 */
export async function handleCallbackQuery(
  ctx: BaseContext
): Promise<boolean> {
  // Check if this is a callback (button click)
  const message = ctx.message;
  if (!message || message.type !== "callback") {
    return false;
  }

  console.log("🔘 Button Click Detected!");
  console.log("   Callback Data:", ctx.text || "[No data]");

  const callbackData = (ctx.text || "") as ButtonCallbackData;
  const sdk = getSDK(ctx);

  try {
    let responseText = "";
    let showAlert = false;

    switch (callbackData) {
      case "info":
        responseText = "ℹ️ Info Button Clicked!\n\nThis is a demonstration of inline button handling in the Omnichat SDK.";
        break;
      case "cancel":
        responseText = "❌ Cancelled!\n\nThe operation was cancelled.";
        showAlert = true;
        break;
      case "help":
        responseText = "🆘 Help!\n\nSend /help to see all available commands.";
        break;
      case "open_modal":
        // Discord: Open modal when button is clicked
        if (ctx.platform === "discord") {
          const discordAdapter = getDiscordAdapter(sdk);
          const rawInteraction = getRawInteraction(message);
          if (discordAdapter && rawInteraction) {
            await discordAdapter.showModal(rawInteraction, {
              customId: "feedback_modal",
              title: "📝 反馈表单",
              components: [
                {
                  customId: "feedback_name",
                  label: "你的名字",
                  style: "Short",
                  placeholder: "请输入你的名字",
                  required: true,
                },
                {
                  customId: "feedback_email",
                  label: "邮箱地址",
                  style: "Short",
                  placeholder: "example@email.com",
                  required: false,
                },
                {
                  customId: "feedback_message",
                  label: "反馈内容",
                  style: "Paragraph",
                  placeholder: "请详细描述你的反馈...",
                  required: true,
                  minLength: DISCORD_LIMITS.MODAL_INPUT_MIN_LENGTH,
                  maxLength: DISCORD_LIMITS.MODAL_INPUT_MAX_LENGTH,
                },
              ],
            });
            console.log("✅ Modal shown");
            return true;
          }
          responseText = "❌ 无法打开模态框，请重试";
        } else {
          responseText = "ℹ️ 模态框仅支持 Discord";
        }
        break;
      default:
        responseText = `Button clicked: ${callbackData}`;
    }

    // Discord: Use interaction reply instead of sending a new message
    if (ctx.platform === "discord") {
      const rawInteraction = getRawInteraction(message);
      if (rawInteraction) {
        if (!rawInteraction.replied && !rawInteraction.deferred) {
          await rawInteraction.reply({ content: responseText, ephemeral: false });
        } else if (rawInteraction.deferred) {
          await rawInteraction.editReply({ content: responseText });
        } else {
          await rawInteraction.followUp({ content: responseText, ephemeral: false });
        }
        console.log("✅ Discord button response sent via interaction");
        return true;
      }
    }

    // Telegram: Use unified API for callback query
    if (ctx.platform === "telegram") {
      try {
        await sdk.answerCallbackQuery(ctx.platform, ctx.messageId, {
          text: responseText,
          showAlert: showAlert,
        });
        console.log("✅ Telegram callback query answered");
      } catch {
        // Fallback if unified API fails - use adapter method
        const telegramAdapter = getTelegramAdapter(sdk);
        if (telegramAdapter?.answerCallbackQuery) {
          await telegramAdapter.answerCallbackQuery(ctx.messageId, {
            text: responseText,
            showAlert: showAlert,
          });
          console.log("✅ Telegram callback query answered (fallback)");
        }
      }
    }

    // Also send a message response (for platforms that need it)
    await ctx.reply({ text: responseText });

    console.log("✅ Button response sent");
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error("❌ Error handling callback:", message);
  }

  return true;
}
