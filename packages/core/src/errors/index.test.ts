import { describe, it, expect } from "vitest";
import {
  SDKError,
  ErrorCode,
  AdapterNotFoundError,
  AdapterNotInitializedError,
  CapabilityNotSupportedError,
  ConfigurationError,
  APICallError,
  NetworkError,
  RateLimitError,
  AuthenticationError,
  PermissionError,
  ValidationError,
  MessageNotFoundError,
  ChatNotFoundError,
  UserNotFoundError,
  FileTooLargeError,
  InvalidMediaError,
  isSDKError,
  isErrorCode,
  wrapError,
} from "./index.js";

describe("Errors", () => {
  describe("SDKError", () => {
    it("should create base SDK error", () => {
      const error = new SDKError("Test error", ErrorCode.UNKNOWN);
      expect(error).toBeInstanceOf(Error);
      expect(error.message).toBe("Test error");
      expect(error.code).toBe(ErrorCode.UNKNOWN);
      expect(error.name).toBe("SDKError");
    });

    it("should support error chaining", () => {
      const cause = new Error("Original error");
      const error = new SDKError("Wrapped error", ErrorCode.API_CALL, { cause });
      expect(error.cause).toBe(cause);
      expect(error.getChain()).toHaveLength(2);
    });

    it("should support context", () => {
      const error = new SDKError("Test error", ErrorCode.UNKNOWN, {
        context: { platform: "telegram", chatId: "123" },
      });
      expect(error.context.platform).toBe("telegram");
      expect(error.context.chatId).toBe("123");
      expect(error.context.timestamp).toBeDefined();
    });

    it("should support withContext", () => {
      const error = new SDKError("Test", ErrorCode.UNKNOWN, {
        context: { platform: "telegram" },
      });
      const extended = error.withContext({ chatId: "123" });
      expect(extended.context.platform).toBe("telegram");
      expect(extended.context.chatId).toBe("123");
    });

    it("should convert to JSON", () => {
      const error = new SDKError("Test", ErrorCode.UNKNOWN);
      const json = error.toJSON();
      expect(json.name).toBe("SDKError");
      expect(json.code).toBe(ErrorCode.UNKNOWN);
      expect(json.message).toBe("Test");
    });
  });

  describe("AdapterNotFoundError", () => {
    it("should create adapter not found error", () => {
      const error = new AdapterNotFoundError("telegram");
      expect(error).toBeInstanceOf(SDKError);
      expect(error.message).toBe('Adapter "telegram" not found or not loaded');
      expect(error.code).toBe(ErrorCode.ADAPTER_NOT_FOUND);
      expect(error.context.platform).toBe("telegram");
    });
  });

  describe("AdapterNotInitializedError", () => {
    it("should create adapter not initialized error", () => {
      const error = new AdapterNotInitializedError("discord");
      expect(error).toBeInstanceOf(SDKError);
      expect(error.message).toContain("not initialized");
      expect(error.code).toBe(ErrorCode.ADAPTER_NOT_INITIALIZED);
      expect(error.context.platform).toBe("discord");
    });
  });

  describe("CapabilityNotSupportedError", () => {
    it("should create capability not supported error", () => {
      const error = new CapabilityNotSupportedError("telegram", "polls");
      expect(error).toBeInstanceOf(SDKError);
      expect(error.message).toBe('Platform "telegram" does not support capability "polls"');
      expect(error.code).toBe(ErrorCode.CAPABILITY_NOT_SUPPORTED);
    });
  });

  describe("ConfigurationError", () => {
    it("should create configuration error", () => {
      const error = new ConfigurationError("Missing required field");
      expect(error).toBeInstanceOf(SDKError);
      expect(error.message).toBe("Configuration error: Missing required field");
      expect(error.code).toBe(ErrorCode.CONFIGURATION);
    });
  });

  describe("APICallError", () => {
    it("should create API call error without status", () => {
      const error = new APICallError("API request failed");
      expect(error).toBeInstanceOf(SDKError);
      expect(error.message).toBe("API request failed");
      expect(error.code).toBe(ErrorCode.API_CALL);
      expect(error.statusCode).toBeUndefined();
    });

    it("should create API call error with status and platform error", () => {
      const platformError = { code: "TELEGRAM_ERROR", description: "Bad Request" };
      const error = new APICallError("API request failed", {
        statusCode: 400,
        platformError,
      });
      expect(error.statusCode).toBe(400);
      expect(error.platformError).toEqual(platformError);
    });
  });

  describe("NetworkError", () => {
    it("should create network error", () => {
      const error = new NetworkError("Connection timeout");
      expect(error).toBeInstanceOf(SDKError);
      expect(error.code).toBe(ErrorCode.NETWORK);
    });
  });

  describe("RateLimitError", () => {
    it("should create rate limit error with retryAfter", () => {
      const error = new RateLimitError("Too many requests", { retryAfter: 60 });
      expect(error).toBeInstanceOf(SDKError);
      expect(error.code).toBe(ErrorCode.RATE_LIMIT);
      expect(error.retryAfter).toBe(60);
    });
  });

  describe("MessageNotFoundError", () => {
    it("should create message not found error", () => {
      const error = new MessageNotFoundError("msg123");
      expect(error).toBeInstanceOf(SDKError);
      expect(error.code).toBe(ErrorCode.MESSAGE_NOT_FOUND);
      expect(error.context.messageId).toBe("msg123");
    });
  });

  describe("ChatNotFoundError", () => {
    it("should create chat not found error", () => {
      const error = new ChatNotFoundError("chat123");
      expect(error).toBeInstanceOf(SDKError);
      expect(error.code).toBe(ErrorCode.CHAT_NOT_FOUND);
      expect(error.context.chatId).toBe("chat123");
    });
  });

  describe("UserNotFoundError", () => {
    it("should create user not found error", () => {
      const error = new UserNotFoundError("user123");
      expect(error).toBeInstanceOf(SDKError);
      expect(error.code).toBe(ErrorCode.USER_NOT_FOUND);
      expect(error.context.userId).toBe("user123");
    });
  });

  describe("FileTooLargeError", () => {
    it("should create file too large error", () => {
      const error = new FileTooLargeError("File exceeds limit", {
        maxSize: 10 * 1024 * 1024,
        actualSize: 20 * 1024 * 1024,
      });
      expect(error).toBeInstanceOf(SDKError);
      expect(error.code).toBe(ErrorCode.FILE_TOO_LARGE);
      expect(error.maxSize).toBe(10 * 1024 * 1024);
      expect(error.actualSize).toBe(20 * 1024 * 1024);
    });
  });

  describe("Utility functions", () => {
    it("isSDKError should identify SDK errors", () => {
      const sdkError = new SDKError("Test", ErrorCode.UNKNOWN);
      const nativeError = new Error("Test");
      expect(isSDKError(sdkError)).toBe(true);
      expect(isSDKError(nativeError)).toBe(false);
    });

    it("isErrorCode should check error code", () => {
      const error = new SDKError("Test", ErrorCode.RATE_LIMIT);
      expect(isErrorCode(error, ErrorCode.RATE_LIMIT)).toBe(true);
      expect(isErrorCode(error, ErrorCode.NETWORK)).toBe(false);
    });

    it("wrapError should wrap native errors", () => {
      const nativeError = new Error("Native error");
      const wrapped = wrapError(nativeError, "Wrapped", ErrorCode.API_CALL, {
        platform: "telegram",
      });
      expect(wrapped).toBeInstanceOf(SDKError);
      expect(wrapped.cause).toBe(nativeError);
      expect(wrapped.context.platform).toBe("telegram");
    });

    it("wrapError should return SDKError as-is with added context", () => {
      const sdkError = new SDKError("Original", ErrorCode.UNKNOWN);
      const wrapped = wrapError(sdkError, "New message", ErrorCode.API_CALL, {
        chatId: "123",
      });
      expect(wrapped.message).toBe("Original"); // Message preserved
      expect(wrapped.context.chatId).toBe("123");
    });
  });

  describe("error instanceof checks", () => {
    it("should identify all error types correctly", () => {
      const errors = [
        new SDKError("Test", ErrorCode.UNKNOWN),
        new AdapterNotFoundError("test"),
        new AdapterNotInitializedError("test"),
        new CapabilityNotSupportedError("test", "test"),
        new ConfigurationError("Test"),
        new APICallError("Test"),
        new NetworkError("Test"),
        new RateLimitError("Test"),
        new AuthenticationError("Test"),
        new PermissionError("Test"),
        new ValidationError("Test"),
        new MessageNotFoundError("123"),
        new ChatNotFoundError("123"),
        new UserNotFoundError("123"),
        new FileTooLargeError("Test"),
        new InvalidMediaError("Test"),
      ];

      for (const error of errors) {
        expect(error).toBeInstanceOf(SDKError);
        expect(error.code).toBeDefined();
        expect(error.context.timestamp).toBeDefined();
      }
    });
  });
});
