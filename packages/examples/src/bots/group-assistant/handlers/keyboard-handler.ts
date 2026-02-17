/**
 * Custom Keyboard Handler
 * Handles button clicks from custom reply keyboards
 */

import type { BaseContext } from "@omnichat/core";
import type { KeyboardButton } from "../types.js";

/**
 * Handle custom keyboard button click - Context API version
 */
export async function handleKeyboardButtonClick(
  ctx: BaseContext
): Promise<boolean> {
  const text = ctx.text || "";

  // Check if this is a keyboard button
  const keyboardButtons: KeyboardButton[] = ["👍 Yes", "👎 No", "❓ Help"];
  if (!keyboardButtons.includes(text as KeyboardButton)) {
    return false;
  }

  console.log("📤 Keyboard button clicked:", text);

  let responseText = "";
  switch (text) {
    case "👍 Yes":
      responseText = "✅ You selected: YES\n\nGreat choice!";
      break;
    case "👎 No":
      responseText = "❌ You selected: NO\n\nThat's okay too!";
      break;
    case "❓ Help":
      responseText = "🆘 Help!\n\nSend /help to see all available commands.";
      break;
  }

  await ctx.reply({ text: responseText });

  console.log("✅ Keyboard response sent");
  return true;
}
