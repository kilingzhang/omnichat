/**
 * Unified Interaction System
 * Cross-platform interaction handling for buttons, select menus, and modals
 */

// Types
export type {
  ButtonStyle,
  UnifiedButton,
  ButtonRow,
  InteractionSelectOption,
  SelectMenuType,
  UnifiedSelectMenu,
  TextInputStyle,
  ModalTextInput,
  UnifiedModal,
  InteractionType,
  InteractionContext,
  ButtonInteractionContext,
  SelectInteractionContext,
  ModalInteractionContext,
  AnyInteractionContext,
  InteractionReplyContent,
  InteractionEmbed,
  InteractionHandler,
  InteractionFilter,
  InteractionRegistrationOptions,
  InteractionPlatform,
} from "./types.js";

export { INTERACTION_CAPABILITIES } from "./types.js";

// Registry and Builders
export {
  InteractionRegistry,
  ResponseBuilder,
  ButtonBuilder,
  SelectMenuBuilder,
  createInteractionRegistry,
  response,
  button,
  selectMenu,
} from "./registry.js";
