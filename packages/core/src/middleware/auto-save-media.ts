import type { BaseContext, ExtendedContext } from "../context/types.js";
import type { ContextMiddleware } from "./types.js";
import type { FullAdapter } from "../core/adapter.js";
import { PLATFORMS } from "../constants/platforms.js";
import { Logger } from "../utils/logger.js";

const logger = new Logger("AutoSaveMedia");

/**
 * Auto-save media files middleware configuration
 */
export interface AutoSaveMediaConfig {
  /**
   * Platforms to enable auto-save for
   * @default [PLATFORMS.TELEGRAM, PLATFORMS.DISCORD, 'slack']
   */
  platforms?: string[];

  /**
   * Media types to save
   * @default ['image', 'video', 'audio', 'file']
   */
  mediaTypes?: string[];

  /**
   * Whether to download file or just save metadata
   * @default true
   */
  downloadFile?: boolean;
}

/**
 * Adapter with optional downloadFileAsBuffer method
 */
interface AdapterWithDownload extends FullAdapter {
  downloadFileAsBuffer?(url: string): Promise<Buffer>;
}

/**
 * Context with SDK reference (set by SDK.handleIncomingMessage)
 */
interface ContextWithSDK extends ExtendedContext {
  sdk?: {
    getStorage(): { isConfigured(): boolean; save(key: string, data: Buffer, meta: Record<string, unknown>): Promise<string> };
    getAdapter(platform: string): FullAdapter | undefined;
  };
}

/**
 * Create middleware to automatically save media files
 */
export function createAutoSaveMediaMiddleware(config: AutoSaveMediaConfig = {}): ContextMiddleware {
  const {
    platforms = [PLATFORMS.TELEGRAM, PLATFORMS.DISCORD, "slack"],
    mediaTypes = ["image", "video", "audio", "file"],
    downloadFile = true,
  } = config;

  return async (ctx: BaseContext, next: () => Promise<void>) => {
    // Cast to extended context
    const extCtx = ctx as ContextWithSDK;

    // Check if platform is enabled
    if (!platforms.includes(ctx.platform)) {
      return next();
    }

    // Check if message has media
    const mediaUrl = ctx.media?.url;
    const mediaType = ctx.media?.type;
    if (!mediaUrl || !mediaType) {
      return next();
    }

    // Check if media type should be saved
    if (!mediaTypes.includes(mediaType)) {
      return next();
    }

    try {
      // Get SDK from context (if available)
      const sdk = extCtx.sdk;
      if (!sdk) {
        logger.debug("No SDK in context");
        return next();
      }

      const storage = sdk.getStorage();
      if (!storage?.isConfigured()) {
        logger.debug("Storage not configured");
        return next();
      }

      // Download and save file
      const adapter = sdk.getAdapter(ctx.platform) as AdapterWithDownload | undefined;

      // Check if adapter has download method
      if (downloadFile && adapter && typeof adapter.downloadFileAsBuffer === "function") {
        logger.debug(`Downloading media: ${mediaUrl} (${mediaType})`);

        const buffer = await adapter.downloadFileAsBuffer(mediaUrl);

        logger.debug(`Downloaded ${buffer.length} bytes`);

        // Generate file key
        const timestamp = Date.now();
        const randomStr = Math.random().toString(36).substring(2, 8);
        const extension = getExtension(mediaType);
        const key = `${timestamp}_${randomStr}${extension}`;

        // Save to storage
        const savedPath = await storage.save(key, buffer, {
          contentType: mediaType,
          platform: ctx.platform,
          messageId: ctx.messageId,
          userId: ctx.from?.id,
          timestamp: ctx.timestamp,
        });

        // Attach storage info to context
        extCtx.storagePath = savedPath;
        extCtx.storageKey = key;
        extCtx.mediaSaved = true;

        logger.info(`Saved media file: ${key} (${buffer.length} bytes)`);
      } else {
        logger.debug("Download method not available");
      }
    } catch (error: unknown) {
      logger.error(`Failed to save media file`, error as Error);
    }

    return next();
  };
}

function getExtension(mediaType: string): string {
  const extensions: Record<string, string> = {
    image: ".jpg",
    video: ".mp4",
    audio: ".mp3",
    file: ".bin",
  };

  return extensions[mediaType] || ".dat";
}
