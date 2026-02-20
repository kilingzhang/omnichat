/**
 * Unified Interaction Types
 * Cross-platform interaction (buttons, callbacks, modals) abstraction
 */

// ============================================================================
// Button Types
// ============================================================================

/**
 * Button style - unified across platforms
 */
export type ButtonStyle =
  | "primary"    // Discord: Primary, Telegram: default
  | "secondary"  // Discord: Secondary, Telegram: default
  | "success"    // Discord: Success, Telegram: default
  | "danger"     // Discord: Danger, Telegram: default
  | "link"       // URL button
  ;

/**
 * Unified button definition
 */
export interface UnifiedButton {
  /** Unique identifier for callback (max 100 chars) */
  id: string;
  /** Button label text */
  label: string;
  /** Button visual style */
  style?: ButtonStyle;
  /** URL for link buttons */
  url?: string;
  /** Emoji to display on button */
  emoji?: string;
  /** Whether button is disabled */
  disabled?: boolean;
}

/**
 * Button row for layout
 */
export interface ButtonRow {
  buttons: UnifiedButton[];
}

// ============================================================================
// Select Menu Types
// ============================================================================

/**
 * Select menu option
 */
export interface InteractionSelectOption {
  /** Option value (max 100 chars) */
  value: string;
  /** Display label (max 100 chars) */
  label: string;
  /** Option description (max 100 chars) */
  description?: string;
  /** Emoji to display */
  emoji?: string;
  /** Whether option is default selected */
  default?: boolean;
}

/**
 * Select menu type
 */
export type SelectMenuType =
  | "string"      // Text options
  | "user"        // User picker
  | "role"        // Role picker (Discord only)
  | "channel"     // Channel picker
  | "mentionable" // User or role (Discord only)
  ;

/**
 * Unified select menu definition
 */
export interface UnifiedSelectMenu {
  /** Unique identifier for callback (max 100 chars) */
  id: string;
  /** Select menu type */
  type?: SelectMenuType;
  /** Placeholder text when nothing selected */
  placeholder?: string;
  /** Available options (for string type) */
  options?: InteractionSelectOption[];
  /** Minimum selections allowed */
  minValues?: number;
  /** Maximum selections allowed */
  maxValues?: number;
  /** Whether menu is disabled */
  disabled?: boolean;
}

// ============================================================================
// Modal Types
// ============================================================================

/**
 * Text input style
 */
export type TextInputStyle =
  | "short"     // Single line
  | "paragraph" // Multi-line
  ;

/**
 * Modal text input field
 */
export interface ModalTextInput {
  /** Field identifier */
  id: string;
  /** Field label (max 45 chars) */
  label: string;
  /** Input style */
  style?: TextInputStyle;
  /** Placeholder text */
  placeholder?: string;
  /** Minimum length */
  minLength?: number;
  /** Maximum length (max 4000) */
  maxLength?: number;
  /** Whether field is required */
  required?: boolean;
  /** Pre-filled value */
  value?: string;
}

/**
 * Modal definition
 */
export interface UnifiedModal {
  /** Unique identifier for callback */
  id: string;
  /** Modal title (max 45 chars) */
  title: string;
  /** Input fields (max 5) */
  inputs: ModalTextInput[];
}

// ============================================================================
// Interaction Context
// ============================================================================

/**
 * Interaction type
 */
export type InteractionType =
  | "button"
  | "select"
  | "modal"
  ;

/**
 * Base interaction context
 * Note: Interaction contexts have their own reply mechanism separate from BaseContext
 */
export interface InteractionContext {
  /** Platform identifier */
  readonly platform: string;
  /** Interaction type */
  readonly interactionType: InteractionType;
  /** Custom ID of the interaction component */
  readonly customId: string;
  /** User who triggered the interaction */
  readonly from: {
    id: string;
    name?: string;
  };
  /** Chat/channel where interaction occurred */
  readonly chatId: string;
  /** Message ID associated with the interaction */
  readonly messageId: string;
  /** Timestamp of the interaction */
  readonly timestamp: number;
  /** Raw interaction data */
  readonly rawInteraction?: unknown;
  /** Defer the response (shows loading state) */
  defer(): Promise<void>;
  /** Reply to the interaction */
  reply(content: InteractionReplyContent): Promise<void>;
  /** Edit the original reply */
  editReply(content: InteractionReplyContent): Promise<void>;
  /** Delete the original reply */
  deleteReply(): Promise<void>;
  /** Whether the interaction has been deferred */
  readonly isDeferred: boolean;
  /** Whether the interaction has been replied to */
  readonly isReplied: boolean;
}

/**
 * Button interaction context
 */
export interface ButtonInteractionContext extends InteractionContext {
  interactionType: "button";
  /** The button that was clicked */
  button: UnifiedButton;
}

/**
 * Select menu interaction context
 */
export interface SelectInteractionContext extends InteractionContext {
  interactionType: "select";
  /** The select menu */
  menu: UnifiedSelectMenu;
  /** Selected values */
  values: string[];
  /** Selected options (for string type) */
  selectedOptions?: InteractionSelectOption[];
  /** Selected users (for user type) */
  selectedUsers?: Array<{ id: string; name: string }>;
  /** Selected roles (for role type) */
  selectedRoles?: Array<{ id: string; name: string }>;
  /** Selected channels (for channel type) */
  selectedChannels?: Array<{ id: string; name: string }>;
}

/**
 * Modal interaction context
 */
export interface ModalInteractionContext extends InteractionContext {
  interactionType: "modal";
  /** The modal that was submitted */
  modal: UnifiedModal;
  /** Submitted field values (keyed by field id) */
  values: Record<string, string>;
}

/**
 * Any interaction context
 */
export type AnyInteractionContext =
  | ButtonInteractionContext
  | SelectInteractionContext
  | ModalInteractionContext
  ;

// ============================================================================
// Reply Types
// ============================================================================

/**
 * Content for interaction replies
 */
export interface InteractionReplyContent {
  /** Text content */
  text?: string;
  /** Buttons to display (max 5 rows, 5 buttons per row on Discord) */
  buttons?: UnifiedButton[] | ButtonRow[];
  /** Select menu to display */
  selectMenu?: UnifiedSelectMenu;
  /** Whether to show as ephemeral (only visible to user) */
  ephemeral?: boolean;
  /** Embed to display */
  embed?: InteractionEmbed;
}

/**
 * Simplified embed for interactions
 */
export interface InteractionEmbed {
  title?: string;
  description?: string;
  color?: number;
  fields?: Array<{
    name: string;
    value: string;
    inline?: boolean;
  }>;
  footer?: {
    text: string;
    iconUrl?: string;
  };
  imageUrl?: string;
  thumbnailUrl?: string;
}

// ============================================================================
// Handler Types
// ============================================================================

/**
 * Interaction handler function
 */
export type InteractionHandler<T extends InteractionContext = InteractionContext> =
  (ctx: T) => void | Promise<void>;

/**
 * Interaction filter function
 */
export type InteractionFilter<T extends InteractionContext = InteractionContext> =
  (ctx: T) => boolean | Promise<boolean>;

/**
 * Interaction registration options
 */
export interface InteractionRegistrationOptions {
  /** Custom ID pattern to match (supports wildcards) */
  customId?: string | RegExp;
  /** Platform filter (undefined = all platforms) */
  platforms?: string[];
  /** One-time handler (removed after first match) */
  once?: boolean;
  /** Timeout in milliseconds */
  timeout?: number;
}

// ============================================================================
// Platform Capability Detection
// ============================================================================

/**
 * Interaction capabilities by platform
 */
export const INTERACTION_CAPABILITIES = {
  telegram: {
    buttons: true,
    inlineButtons: true,
    selectMenu: false,     // Not natively supported
    modal: false,          // Not natively supported
    ephemeral: false,      // Not supported
    maxButtonsPerRow: 8,
    maxRows: 100,          // Effectively unlimited
    interactionTimeout: 0, // No timeout
  },
  discord: {
    buttons: true,
    inlineButtons: true,
    selectMenu: true,
    modal: true,
    ephemeral: true,
    maxButtonsPerRow: 5,
    maxRows: 5,
    interactionTimeout: 3000, // 3 seconds to respond
  },
} as const;

export type InteractionPlatform = keyof typeof INTERACTION_CAPABILITIES;
