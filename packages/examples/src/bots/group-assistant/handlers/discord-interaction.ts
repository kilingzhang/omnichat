/**
 * Discord Interaction Handler
 * Handles slash commands, buttons, select menus, and modals
 */

import { PLATFORMS, DISCORD_LIMITS } from "@omnichat/core";
import type { BotInstance, CommandRegistry } from "../types.js";
import { handleCallbackQuery } from "./callback-handler.js";
import { DISPLAY_LIMITS } from "../constants.js";

/**
 * Handle Discord interactions (slash commands, buttons, menus, etc.)
 */
export async function handleDiscordInteraction(
  interaction: any,
  botInstance: BotInstance,
  commands: CommandRegistry
): Promise<void> {
  const Discord = await import("discord.js");

  console.log("🎮 Discord Interaction:");
  console.log("   Type:", interaction.type);

  // Get the raw discord.js interaction object
  const rawInteraction = interaction.raw;
  if (!rawInteraction) {
    console.error("❌ No raw interaction available");
    return;
  }

  // Handle slash commands
  if (interaction.type === Discord.InteractionType.ApplicationCommand) {
    const commandName = rawInteraction.commandName;
    console.log("   Command:", commandName);

    // Map slash commands to bot commands
    const commandMap: Record<string, string> = {
      "start": "/start",
      "help": "/help",
      "id": "/id",
      "info": "/info",
      "welcome": "/welcome",
      "rules": "/rules",
      "announce": "/announce",
      "stats": "/stats",
      "warn": "/warn",
      "mute": "/mute",
      "kick": "/kick",
      "ban": "/ban",
      "poll": "/poll",
      "note": "/note",
      "dm": "/dm",
      "buttons": "/buttons",
      "selectmenu": "/selectmenu",
      "modal": "/modal",
      "embed": "/embed",
      "caps": "/caps",
    };

    // User context menu commands
    if (rawInteraction.isUserContextMenuCommand?.()) {
      const targetUser = rawInteraction.targetUser;
      if (commandName === "查看用户信息") {
        await rawInteraction.deferReply();
        await rawInteraction.editReply({
          content: [
            `👤 用户信息`,
            "",
            `📛 用户名: ${targetUser.username}`,
            `🆔 ID: ${targetUser.id}`,
            `🤖 Bot: ${targetUser.bot ? "是" : "否"}`,
            `📅 创建时间: ${targetUser.createdAt.toISOString().split("T")[0]}`,
          ].join("\n"),
        });
        return;
      }
    }

    // Message context menu commands
    if (rawInteraction.isMessageContextMenuCommand?.()) {
      const targetMessage = rawInteraction.targetMessage;
      if (commandName === "引用消息") {
        await rawInteraction.deferReply();
        await rawInteraction.editReply({
          content: [
            `💬 引用消息`,
            "",
            `👤 作者: ${targetMessage.author.username}`,
            `📝 内容: ${targetMessage.content?.substring(0, DISPLAY_LIMITS.MESSAGE_PREVIEW_LENGTH) || "[媒体/嵌入]"}`,
            `📅 时间: ${targetMessage.createdAt.toLocaleString()}`,
          ].join("\n"),
        });
        return;
      }
      if (commandName === "翻译消息") {
        await rawInteraction.deferReply();
        await rawInteraction.editReply({
          content: `🌐 翻译功能开发中...\n\n原文: ${targetMessage.content?.substring(0, DISPLAY_LIMITS.TRANSLATION_PREVIEW_LENGTH) || "[无文本]"}`,
        });
        return;
      }
    }

    // Regular slash commands
    const botCommand = commandMap[commandName];
    if (botCommand && commands[botCommand]) {
      // Defer the reply first
      await rawInteraction.deferReply();

      // Extract slash command options and build full command text
      let fullCommandText = botCommand;
      if (rawInteraction.options && typeof rawInteraction.options.data !== 'undefined') {
        const optionsData = rawInteraction.options.data;
        if (Array.isArray(optionsData) && optionsData.length > 0) {
          // For poll and other multi-arg commands, concatenate all option values
          const optionValues = optionsData.map((opt: any) => {
            // Handle different option types
            if (opt.value !== undefined) return String(opt.value);
            return '';
          }).filter(Boolean).join(' ');
          if (optionValues) {
            fullCommandText = `${botCommand} ${optionValues}`;
          }
        }
        // Handle subcommands
        if (rawInteraction.options.getSubcommand) {
          try {
            const subcommand = rawInteraction.options.getSubcommand(false);
            if (subcommand) {
              fullCommandText = `${botCommand} ${subcommand}`;
            }
          } catch {
            // No subcommand, ignore
          }
        }
      }

      console.log("   Full command text:", fullCommandText);

      // Create a synthetic context for the command handler
      const syntheticContext: any = {
        platform: PLATFORMS.DISCORD,
        messageId: interaction.id,
        chatId: interaction.channelId || interaction.user.id,
        chat: {
          id: interaction.channelId || interaction.user.id,
          type: interaction.guildId ? "channel" : "private",
        },
        from: {
          id: interaction.user.id,
          name: interaction.user.username,
        },
        text: fullCommandText,
        timestamp: Date.now(),
        message: {
          platform: PLATFORMS.DISCORD,
          type: "text",
          from: {
            id: interaction.user.id,
            name: interaction.user.username,
            type: "user",
          },
          to: {
            id: interaction.channelId || interaction.user.id,
            type: interaction.guildId ? "channel" : "user",
          },
          content: {
            text: fullCommandText,
          },
          messageId: interaction.id,
          timestamp: Date.now(),
          raw: rawInteraction,
        },
        sdk: botInstance.sdk,
        reply: async (content: any) => {
          if (!rawInteraction.replied && !rawInteraction.deferred) {
            await rawInteraction.reply({ content: content.text, ephemeral: false });
          } else if (rawInteraction.deferred) {
            await rawInteraction.editReply({ content: content.text });
          } else {
            await rawInteraction.followUp({ content: content.text, ephemeral: false });
          }
        },
      };

      try {
        await commands[botCommand].handler(syntheticContext);

        // Check if the command handler has responded via interaction
        // If not, we need to use editReply since we already deferred
        // Note: sdk.send sends a new message, not a reply to the interaction
        // So we should mark the interaction as handled by sending a confirmation
        if (!rawInteraction.replied) {
          // The command used sdk.send which creates a new message
          // We still need to complete the deferred reply
          await rawInteraction.editReply({ content: "✅ 命令已执行" });
        }
      } catch (error: any) {
        console.error(`❌ Error executing slash command ${commandName}:`, error);
        if (rawInteraction.deferred && !rawInteraction.replied) {
          await rawInteraction.editReply({ content: `❌ 执行命令时出错: ${error.message}` });
        } else if (!rawInteraction.replied) {
          await rawInteraction.reply({ content: `❌ 执行命令时出错: ${error.message}`, ephemeral: true });
        }
      }
    } else {
      // Unknown command
      await rawInteraction.deferReply();
      await rawInteraction.editReply({
        content: `❓ 未知命令: /${commandName}\n\n使用 /help 查看所有可用命令`,
      });
    }
  }

  // Handle button clicks (MessageComponent interactions)
  if (interaction.type === Discord.InteractionType.MessageComponent) {
    const customId = rawInteraction.customId;
    console.log("   Custom ID:", customId);
    console.log("   Component Type:", rawInteraction.componentType);

    // Handle button clicks
    if (rawInteraction.isButton()) {
      console.log("   🔘 Button clicked:", customId);

      // Handle open_modal directly to avoid interaction timeout
      if (customId === "open_modal") {
        try {
          const modalBuilder = new Discord.ModalBuilder()
            .setCustomId("feedback_modal")
            .setTitle("📝 反馈表单");

          const nameInput = new Discord.TextInputBuilder()
            .setCustomId("feedback_name")
            .setLabel("你的名字")
            .setStyle(Discord.TextInputStyle.Short)
            .setPlaceholder("请输入你的名字")
            .setRequired(true);

          const emailInput = new Discord.TextInputBuilder()
            .setCustomId("feedback_email")
            .setLabel("邮箱地址")
            .setStyle(Discord.TextInputStyle.Short)
            .setPlaceholder("example@email.com")
            .setRequired(false);

          const messageInput = new Discord.TextInputBuilder()
            .setCustomId("feedback_message")
            .setLabel("反馈内容")
            .setStyle(Discord.TextInputStyle.Paragraph)
            .setPlaceholder("请详细描述你的反馈...")
            .setRequired(true)
            .setMinLength(DISCORD_LIMITS.MODAL_INPUT_MIN_LENGTH)
            .setMaxLength(DISCORD_LIMITS.MODAL_INPUT_MAX_LENGTH);

          const firstActionRow = new Discord.ActionRowBuilder<typeof nameInput>().addComponents(nameInput);
          const secondActionRow = new Discord.ActionRowBuilder<typeof emailInput>().addComponents(emailInput);
          const thirdActionRow = new Discord.ActionRowBuilder<typeof messageInput>().addComponents(messageInput);

          modalBuilder.addComponents(firstActionRow, secondActionRow, thirdActionRow);

          await rawInteraction.showModal(modalBuilder);
          console.log("✅ Modal shown");
        } catch (error: any) {
          console.error("❌ Failed to show modal:", error);
          await rawInteraction.reply({
            content: `❌ 无法打开模态框: ${error.message}`,
            ephemeral: true,
          });
        }
      } else {
        // Create a synthetic context for the callback handler
        const syntheticCallbackContext: any = {
          platform: PLATFORMS.DISCORD,
          messageId: interaction.id,
          chatId: interaction.channelId || interaction.user.id,
          chat: {
            id: interaction.channelId || interaction.user.id,
            type: interaction.guildId ? "channel" : "private",
          },
          from: {
            id: interaction.user.id,
            name: interaction.user.username,
          },
          text: customId,
          timestamp: Date.now(),
          message: {
            platform: PLATFORMS.DISCORD,
            type: "callback",
            from: {
              id: interaction.user.id,
              name: interaction.user.username,
              type: "user",
            },
            to: {
              id: interaction.channelId || interaction.user.id,
              type: interaction.guildId ? "channel" : "user",
            },
            content: {
              text: customId,
            },
            messageId: interaction.id,
            timestamp: Date.now(),
            raw: rawInteraction,
          },
          sdk: botInstance.sdk,
          reply: async (content: any) => {
            if (!rawInteraction.replied && !rawInteraction.deferred) {
              await rawInteraction.reply({ content: content.text, ephemeral: false });
            } else if (rawInteraction.deferred) {
              await rawInteraction.editReply({ content: content.text });
            } else {
              await rawInteraction.followUp({ content: content.text, ephemeral: false });
            }
          },
        };

        // Process through callback handler
        try {
          await handleCallbackQuery(syntheticCallbackContext);
        } catch (error: any) {
          console.error(`❌ Error handling button click:`, error);
          await rawInteraction.reply({
            content: `❌ 处理按钮点击时出错: ${error.message}`,
            ephemeral: true,
          });
        }
      }
    }

    // Handle select menu selections
    if (rawInteraction.isStringSelectMenu()) {
      const selectedValues = rawInteraction.values;
      console.log("   📋 Select menu values:", selectedValues);

      await rawInteraction.reply({
        content: `✅ 你选择了: ${selectedValues.join(", ")}`,
        ephemeral: true,
      });
    }

    // Handle user/role/channel select menus
    if (rawInteraction.isUserSelectMenu()) {
      const selectedUsers = rawInteraction.users;
      console.log("   👥 Users selected:", selectedUsers.map((u: any) => u.username));

      await rawInteraction.reply({
        content: `✅ 你选择了用户: ${selectedUsers.map((u: any) => u.username).join(", ")}`,
        ephemeral: true,
      });
    }

    if (rawInteraction.isRoleSelectMenu()) {
      const selectedRoles = rawInteraction.roles;
      console.log("   🏷️ Roles selected:", selectedRoles.map((r: any) => r.name));

      await rawInteraction.reply({
        content: `✅ 你选择了角色: ${selectedRoles.map((r: any) => r.name).join(", ")}`,
        ephemeral: true,
      });
    }

    if (rawInteraction.isChannelSelectMenu()) {
      const selectedChannels = rawInteraction.channels;
      console.log("   📺 Channels selected:", selectedChannels.map((c: any) => c.name));

      await rawInteraction.reply({
        content: `✅ 你选择了频道: ${selectedChannels.map((c: any) => c.name).join(", ")}`,
        ephemeral: true,
      });
    }

    if (rawInteraction.isMentionableSelectMenu()) {
      const selectedMentionables = rawInteraction.values;
      console.log("   📌 Mentionables selected:", selectedMentionables);

      await rawInteraction.reply({
        content: `✅ 你选择了: ${selectedMentionables.join(", ")}`,
        ephemeral: true,
      });
    }
  }

  // Handle modal submissions
  if (interaction.type === Discord.InteractionType.ModalSubmit) {
    const modalCustomId = rawInteraction.customId;
    console.log("   📝 Modal submitted:", modalCustomId);

    // Extract form data
    const fields: Record<string, string> = {};
    rawInteraction.fields.fields.forEach((field: any) => {
      fields[field.customId] = field.value;
    });

    console.log("   📋 Form data:", fields);

    if (modalCustomId === "feedback_modal") {
      const response = [
        "📝 反馈已收到！",
        "",
        `👤 姓名: ${fields["feedback_name"] || "未填写"}`,
        `📧 邮箱: ${fields["feedback_email"] || "未填写"}`,
        `💬 内容: ${fields["feedback_message"] || "未填写"}`,
      ].join("\n");

      await rawInteraction.reply({ content: response, ephemeral: true });
    } else {
      await rawInteraction.reply({
        content: `✅ 模态框已提交\n\n数据: ${JSON.stringify(fields, null, 2)}`,
        ephemeral: true,
      });
    }
  }
}
