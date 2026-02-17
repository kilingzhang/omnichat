/**
 * Error codes enum for type-safe error handling
 */
export enum ErrorCode {
  // General
  UNKNOWN = "UNKNOWN",
  CONFIGURATION = "CONFIGURATION_ERROR",
  VALIDATION = "VALIDATION_ERROR",

  // Adapter
  ADAPTER_NOT_FOUND = "ADAPTER_NOT_FOUND",
  ADAPTER_NOT_INITIALIZED = "ADAPTER_NOT_INITIALIZED",
  CAPABILITY_NOT_SUPPORTED = "CAPABILITY_NOT_SUPPORTED",

  // API
  API_CALL = "API_CALL_ERROR",
  NETWORK = "NETWORK_ERROR",
  RATE_LIMIT = "RATE_LIMIT_ERROR",
  AUTHENTICATION = "AUTHENTICATION_ERROR",
  PERMISSION = "PERMISSION_ERROR",

  // Platform specific
  PLATFORM_ERROR = "PLATFORM_ERROR",
  MESSAGE_NOT_FOUND = "MESSAGE_NOT_FOUND",
  CHAT_NOT_FOUND = "CHAT_NOT_FOUND",
  USER_NOT_FOUND = "USER_NOT_FOUND",
  FILE_TOO_LARGE = "FILE_TOO_LARGE",
  INVALID_MEDIA = "INVALID_MEDIA",
}

/**
 * Error context for debugging
 */
export interface ErrorContext {
  platform?: string;
  adapterId?: string;
  method?: string;
  chatId?: string;
  messageId?: string;
  userId?: string;
  timestamp: number;
  [key: string]: unknown;
}

/**
 * Base error class for all SDK errors
 * Supports error chaining and rich context
 */
export class SDKError extends Error {
  public readonly code: ErrorCode | string;
  public readonly cause?: Error;
  public readonly context: ErrorContext;

  constructor(
    message: string,
    code: ErrorCode | string,
    options?: { cause?: Error; context?: Partial<ErrorContext> }
  ) {
    super(message);
    this.name = "SDKError";
    this.code = code;
    this.cause = options?.cause;
    this.context = {
      timestamp: Date.now(),
      ...options?.context,
    };

    // Maintain proper stack trace in V8 environments
    if (Error.captureStackTrace) {
      Error.captureStackTrace(this, this.constructor);
    }
  }

  /**
   * Create a new error with additional context
   */
  withContext(context: Partial<ErrorContext>): SDKError {
    return new SDKError(this.message, this.code, {
      cause: this.cause,
      context: { ...this.context, ...context },
    });
  }

  /**
   * Get full error chain as array
   */
  getChain(): Error[] {
    const chain: Error[] = [this];
    let current: Error | undefined = this.cause;
    while (current) {
      chain.push(current);
      current = (current as SDKError).cause;
    }
    return chain;
  }

  /**
   * Get formatted error message with chain
   */
  toString(): string {
    let msg = `${this.name} [${this.code}]: ${this.message}`;
    if (this.cause) {
      msg += `\n  Caused by: ${this.cause.message}`;
    }
    return msg;
  }

  /**
   * Get JSON representation for logging
   */
  toJSON(): Record<string, unknown> {
    return {
      name: this.name,
      code: this.code,
      message: this.message,
      context: this.context,
      stack: this.stack,
      cause: this.cause
        ? {
            name: this.cause.name,
            message: this.cause.message,
          }
        : undefined,
    };
  }
}

/**
 * Adapter not found error
 */
export class AdapterNotFoundError extends SDKError {
  constructor(platform: string, context?: Partial<ErrorContext>) {
    super(`Adapter "${platform}" not found or not loaded`, ErrorCode.ADAPTER_NOT_FOUND, { context: { platform, ...context } });
    this.name = "AdapterNotFoundError";
  }
}

/**
 * Adapter not initialized error
 */
export class AdapterNotInitializedError extends SDKError {
  constructor(platform: string, context?: Partial<ErrorContext>) {
    super(`Adapter "${platform}" not initialized. Call init() first.`, ErrorCode.ADAPTER_NOT_INITIALIZED, { context: { platform, ...context } });
    this.name = "AdapterNotInitializedError";
  }
}

/**
 * Capability not supported error
 */
export class CapabilityNotSupportedError extends SDKError {
  constructor(platform: string, capability: string, context?: Partial<ErrorContext>) {
    super(
      `Platform "${platform}" does not support capability "${capability}"`,
      ErrorCode.CAPABILITY_NOT_SUPPORTED,
      { context: { platform, ...context } }
    );
    this.name = "CapabilityNotSupportedError";
  }
}

/**
 * Configuration error
 */
export class ConfigurationError extends SDKError {
  constructor(message: string, context?: Partial<ErrorContext>) {
    super(`Configuration error: ${message}`, ErrorCode.CONFIGURATION, { context });
    this.name = "ConfigurationError";
  }
}

/**
 * API call errors
 */
export class APICallError extends SDKError {
  public readonly statusCode?: number;
  public readonly platformError?: unknown;

  constructor(
    message: string,
    options?: {
      statusCode?: number;
      platformError?: unknown;
      cause?: Error;
      context?: Partial<ErrorContext>;
    }
  ) {
    super(message, ErrorCode.API_CALL, options);
    this.name = "APICallError";
    this.statusCode = options?.statusCode;
    this.platformError = options?.platformError;
  }
}

export class NetworkError extends SDKError {
  constructor(message: string, options?: { cause?: Error; context?: Partial<ErrorContext> }) {
    super(message, ErrorCode.NETWORK, options);
    this.name = "NetworkError";
  }
}

export class RateLimitError extends SDKError {
  public readonly retryAfter?: number;

  constructor(
    message: string,
    options?: { retryAfter?: number; cause?: Error; context?: Partial<ErrorContext> }
  ) {
    super(message, ErrorCode.RATE_LIMIT, options);
    this.name = "RateLimitError";
    this.retryAfter = options?.retryAfter;
  }
}

export class AuthenticationError extends SDKError {
  constructor(message: string, context?: Partial<ErrorContext>) {
    super(message, ErrorCode.AUTHENTICATION, { context });
    this.name = "AuthenticationError";
  }
}

export class PermissionError extends SDKError {
  constructor(message: string, context?: Partial<ErrorContext>) {
    super(message, ErrorCode.PERMISSION, { context });
    this.name = "PermissionError";
  }
}

/**
 * Validation error
 */
export class ValidationError extends SDKError {
  constructor(message: string, context?: Partial<ErrorContext>) {
    super(`Validation error: ${message}`, ErrorCode.VALIDATION, { context });
    this.name = "ValidationError";
  }
}

/**
 * Message not found error
 */
export class MessageNotFoundError extends SDKError {
  constructor(messageId: string, context?: Partial<ErrorContext>) {
    super(`Message "${messageId}" not found`, ErrorCode.MESSAGE_NOT_FOUND, { context: { messageId, ...context } });
    this.name = "MessageNotFoundError";
  }
}

/**
 * Chat not found error
 */
export class ChatNotFoundError extends SDKError {
  constructor(chatId: string, context?: Partial<ErrorContext>) {
    super(`Chat "${chatId}" not found`, ErrorCode.CHAT_NOT_FOUND, { context: { chatId, ...context } });
    this.name = "ChatNotFoundError";
  }
}

/**
 * User not found error
 */
export class UserNotFoundError extends SDKError {
  constructor(userId: string, context?: Partial<ErrorContext>) {
    super(`User "${userId}" not found`, ErrorCode.USER_NOT_FOUND, { context: { userId, ...context } });
    this.name = "UserNotFoundError";
  }
}

/**
 * File too large error
 */
export class FileTooLargeError extends SDKError {
  public readonly maxSize?: number;
  public readonly actualSize?: number;

  constructor(
    message: string,
    options?: { maxSize?: number; actualSize?: number; context?: Partial<ErrorContext> }
  ) {
    super(message, ErrorCode.FILE_TOO_LARGE, options);
    this.name = "FileTooLargeError";
    this.maxSize = options?.maxSize;
    this.actualSize = options?.actualSize;
  }
}

/**
 * Invalid media error
 */
export class InvalidMediaError extends SDKError {
  constructor(message: string, context?: Partial<ErrorContext>) {
    super(message, ErrorCode.INVALID_MEDIA, { context });
    this.name = "InvalidMediaError";
  }
}

/**
 * Utility function to check if error is an SDK error
 */
export function isSDKError(error: unknown): error is SDKError {
  return error instanceof SDKError;
}

/**
 * Utility function to check error code
 */
export function isErrorCode(error: unknown, code: ErrorCode): error is SDKError {
  return isSDKError(error) && error.code === code;
}

/**
 * Wrap a native error with SDK context
 */
export function wrapError(
  error: unknown,
  message: string,
  code: ErrorCode | string = ErrorCode.UNKNOWN,
  context?: Partial<ErrorContext>
): SDKError {
  if (error instanceof SDKError) {
    return error.withContext(context || {});
  }
  return new SDKError(message, code, {
    cause: error instanceof Error ? error : new Error(String(error)),
    context,
  });
}
