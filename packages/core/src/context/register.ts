/**
 * Platform Context Registration
 *
 * Registers platform-specific context creators to enable platform extensions.
 * This module should be imported during SDK initialization.
 */

import { registerContextCreator } from "./factory.js";
import { createTelegramContext } from "./telegram-context.js";
import { createDiscordContext } from "./discord-context.js";
import { createBaseContext } from "./base-context.js";
import type { OmnichatContext, BaseContext, TelegramContextExtension, DiscordContextExtension } from "./types.js";
import type { Message } from "../models/message.js";
import type { FullAdapter } from "../core/adapter.js";

/**
 * OmnichatContext with mutable platform extension properties
 * This internal type allows setting the platform-specific properties
 */
interface MutableOmnichatContext extends BaseContext {
  telegram?: TelegramContextExtension;
  discord?: DiscordContextExtension;
}

/**
 * Create an OmnichatContext with platform extensions
 * This wrapper adds the platform-specific property (telegram/discord) to the context
 */
function createOmnichatContext(adapter: FullAdapter, message: Message): OmnichatContext {
  const platform = message.platform;

  // Create the base context using platform-specific creator or fallback
  let baseContext: BaseContext;
  let telegramExtension: TelegramContextExtension | undefined;
  let discordExtension: DiscordContextExtension | undefined;

  switch (platform) {
    case "telegram":
      const tgContext = createTelegramContext(adapter, message);
      baseContext = tgContext;
      telegramExtension = tgContext;
      break;
    case "discord":
      const dcContext = createDiscordContext(adapter, message);
      baseContext = dcContext;
      discordExtension = dcContext;
      break;
    default:
      baseContext = createBaseContext(adapter, message);
  }

  // Create the OmnichatContext with platform extension
  const omnichatContext = baseContext as MutableOmnichatContext;

  // Add platform-specific extension property
  if (telegramExtension) {
    omnichatContext.telegram = telegramExtension;
  } else if (discordExtension) {
    omnichatContext.discord = discordExtension;
  }

  return omnichatContext as OmnichatContext;
}

/**
 * Register all platform context creators
 * Call this during SDK initialization to enable platform extensions
 */
export function registerPlatformContexts(): void {
  // Register Telegram context creator
  registerContextCreator("telegram", (adapter, message) => {
    return createOmnichatContext(adapter, message);
  });

  // Register Discord context creator
  registerContextCreator("discord", (adapter, message) => {
    return createOmnichatContext(adapter, message);
  });
}

// Auto-register when this module is imported
// This ensures platform extensions are available without explicit registration
registerPlatformContexts();
