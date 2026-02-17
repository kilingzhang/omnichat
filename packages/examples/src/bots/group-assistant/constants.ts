/**
 * Group Assistant Constants
 * Centralized constants to avoid magic numbers
 */

import { TIME_MS, BOT_LIMITS } from "@omnichat/core";

// Re-export core constants for convenience
export { TIME_MS, BOT_LIMITS };

/**
 * Platform brand colors (for embeds)
 */
export const PLATFORM_COLORS = {
  DISCORD_BLURPLE: 0x5865F2,
  TELEGRAM_BLUE: 0x0088cc,
  SLACK_PURPLE: 0x4A154B,
} as const;

/**
 * Text display limits
 */
export const DISPLAY_LIMITS = {
  /** Max characters to show in message preview */
  MESSAGE_PREVIEW_LENGTH: 100,
  /** Max characters to show in short preview */
  SHORT_PREVIEW_LENGTH: 50,
  /** Max characters to show in translation preview */
  TRANSLATION_PREVIEW_LENGTH: 200,
  /** Max characters for bot mention text preview */
  BOT_MENTION_PREVIEW_LENGTH: 50,
  /** Reserved space for button index prefix (e.g., "1. ") */
  BUTTON_INDEX_RESERVED_LENGTH: 10,
} as const;

/**
 * Default values
 */
export const DEFAULTS = {
  /** Default page size for lists */
  PAGE_SIZE: BOT_LIMITS.PAGE_SIZE_DEFAULT,
  /** Max notes to display in list */
  NOTES_DISPLAY_MAX: 10,
  /** Help text command name padding */
  HELP_COMMAND_PADDING: 10,
} as const;

/**
 * Time-related constants (re-exported from core with additions)
 */
export const TIME = {
  ...TIME_MS,
  /** Seconds in a minute */
  SECONDS_PER_MINUTE: 60,
  /** Minutes in an hour */
  MINUTES_PER_HOUR: 60,
  /** Hours in a day */
  HOURS_PER_DAY: 24,
} as const;
