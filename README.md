# Omnichat

🚀 **Omnichannel messaging SDK for all platforms**

Write once, run everywhere. Send and receive messages across Telegram, Discord, Slack, and more with a single, unified API.

## 🎯 Features

- **📦 Unified API**: One interface for all platforms
- **📋 Unified Command Registry**: Define commands once, use everywhere
- **🎛️ Unified Interaction System**: Cross-platform buttons, menus, modals
- **🔌 Plugin Architecture**: Easy to add new platforms
- **⚡ Capability-Driven**: Automatically detects and exposes available features
- **🛡️ Type-Safe**: Full TypeScript support
- **🔧 Middleware**: Extensible message processing pipeline
- **📝 Logging**: Built-in logging system for debugging and monitoring

## 📦 Installation

```bash
pnpm install @omnichat/core @omnichat/telegram
```

## 🚀 Quick Start

### 1. 安装依赖

```bash
pnpm install
```

### 2. 配置环境变量

在项目根目录创建 `.env` 文件：

```bash
# 单个 Telegram Bot
BOTS=[{"id":"telegram","platform":"telegram","name":"mybot","telegram":{"apiToken":"YOUR_TELEGRAM_TOKEN"}}]

# 单个 Discord Bot
BOTS=[{"id":"discord","platform":"discord","name":"mybot","discord":{"botToken":"YOUR_DISCORD_TOKEN","clientId":"YOUR_CLIENT_ID"}}]

# 多平台：同时运行 Telegram 和 Discord
BOTS=[{"id":"telegram","platform":"telegram","name":"mybot","telegram":{"apiToken":"YOUR_TELEGRAM_TOKEN"}},{"id":"discord","platform":"discord","name":"mybot","discord":{"botToken":"YOUR_DISCORD_TOKEN","clientId":"YOUR_CLIENT_ID"}}]
```

### 3. 启动 Bot

```bash
./bot.sh start
```

### Bot 管理命令

| 命令 | 说明 |
|------|------|
| `./bot.sh start` | 开发模式启动 |
| `./bot.sh start:prod` | 生产模式启动 |
| `./bot.sh stop` | 停止 bot |
| `./bot.sh restart` | 重启 bot |
| `./bot.sh status` | 查看状态 |
| `./bot.sh logs -f` | 实时查看日志 |
| `./bot.sh logs -g ERROR` | 过滤错误日志 |

### SDK 使用示例

```typescript
import { SDK } from "@omnichat/core";
import { TelegramAdapter } from "@omnichat/telegram";

// Initialize SDK
const sdk = new SDK({
  adapters: {
    telegram: {
      class: TelegramAdapter,
      config: {
        apiToken: "YOUR_BOT_TOKEN",
      },
    },
  },
});

await sdk.init();

// Send a message
await sdk.send("telegram", {
  text: "Hello, world!",
}, {
  to: "123456789", // Chat ID
});

// Listen for messages
sdk.on(async (message) => {
  console.log(`Received: ${message.content.text}`);
});
```

## 🧩 Supported Platforms

| Platform | Adapter Package | Status | Notes |
|----------|----------------|--------|-------|
| Telegram | `@omnichat/telegram` | ✅ Production Ready | Full feature support, 50+ methods, inline mode, games |
| Discord | `@omnichat/discord` | ✅ Production Ready | Full feature support, 40+ methods, slash commands |

> **Note**: Currently focusing on Telegram and Discord adapters.

## 📨 Message Operations

### Send Messages

```typescript
// Send text
await sdk.send("telegram", { text: "Hello" }, { to: "123456789" });

// Send media
await sdk.send("telegram", {
  mediaUrl: "https://example.com/image.jpg",
  mediaType: "image",
  text: "Check this out!"
}, { to: "123456789" });
```

### Reply / Edit / Delete

```typescript
// Reply to a message
await sdk.reply("telegram", chatId, messageId, { text: "I agree!" });

// Edit a message
await sdk.edit("telegram", chatId, messageId, "Updated text");

// Delete a message
await sdk.delete("telegram", chatId, messageId);
```

### Reactions

```typescript
// Add reaction
await sdk.addReaction("telegram", chatId, messageId, "👍");

// Remove reaction
await sdk.removeReaction("telegram", chatId, messageId, "👍");
```

### Interactive Messages

```typescript
// Buttons
await sdk.sendButtons("telegram", "123456789", "Choose one:", [
  [{ text: "Option A", data: "a" }],
  [{ text: "Option B", data: "b" }],
]);

// Polls
await sdk.sendPoll("telegram", "123456789", {
  question: "What's your favorite color?",
  options: ["Red", "Blue", "Green"],
});
```

### Inline Mode (Telegram)

```typescript
// Register inline query handler
const telegramAdapter = sdk.getAdapter("telegram");
telegramAdapter.onInlineQuery(async (query) => {
  // query.id - unique query ID
  // query.query - user's search text
  // query.from - user info

  return {
    results: [
      {
        type: "article",
        id: "1",
        title: "Result 1",
        description: "Description here",
        inputMessageContent: {
          messageText: "Hello from inline mode!"
        }
      }
    ],
    nextOffset: "10", // for pagination
  };
});
```

### Games (Telegram)

```typescript
// Send a game (must be created via @BotFather first)
await telegramAdapter.sendGame(chatId, "my_game");

// Set game score
await telegramAdapter.setGameScore(userId, 100, chatId, messageId);

// Get game high scores
const scores = await telegramAdapter.getGameHighScores(userId, chatId, messageId);
// Returns: [{ position: 1, userId: "123", score: 100 }, ...]
```

## 📁 File Operations

The SDK provides a unified file interface through the `FileAdapter` interface:

```typescript
import { FileInfo, DownloadResult, UploadResult } from "@omnichat/core";

// Download a file
const result = await adapter.downloadFile("file_id");
console.log(result.info.name);     // File name
console.log(result.info.size);     // File size in bytes
console.log(result.info.mimeType); // MIME type
console.log(result.buffer);        // File content as Buffer

// Download to a specific path
const result = await adapter.downloadFile("file_id", { path: "/tmp/file.jpg" });
console.log(result.localPath);     // "/tmp/file.jpg"

// Get file info without downloading
const info: FileInfo = await adapter.getFileInfo("file_id");
console.log(info.url);             // Temporary download URL
console.log(info.expiresAt);       // URL expiration timestamp

// Get temporary URL directly
const url: string = await adapter.getFileUrl("file_id");

// Upload a file
const uploadResult: UploadResult = await adapter.uploadFile(
  "chat_id",
  Buffer.from("file content"),  // or file path string
  {
    name: "document.pdf",
    mimeType: "application/pdf",
    caption: "Important document"
  }
);
console.log(uploadResult.id);      // Uploaded file ID
```

## ⚠️ Error Handling

The SDK provides a comprehensive error handling system with typed error codes:

```typescript
import {
  SDKError,
  ErrorCode,
  isSDKError,
  isErrorCode,
  wrapError,
  // Specific error types
  AdapterNotFoundError,
  AdapterNotInitializedError,
  AuthenticationError,
  ChatNotFoundError,
  NetworkError,
  APICallError,
  MessageNotFoundError,
  FileTooLargeError,
  InvalidMediaError,
} from "@omnichat/core";

// Error codes for type-safe handling
try {
  await sdk.send("telegram", { text: "Hello" }, { to: "123456789" });
} catch (error) {
  if (isSDKError(error)) {
    console.log(error.code);      // ErrorCode.ADAPTER_NOT_INITIALIZED
    console.log(error.context);   // { platform: "telegram", method: "send" }
    console.log(error.cause);     // Original error if wrapped

    // Type-safe error code checking
    if (isErrorCode(error, ErrorCode.ADAPTER_NOT_INITIALIZED)) {
      // Handle not initialized
    }
  }
}

// Platform API errors are automatically mapped to SDK errors
try {
  await adapter.send(chatId, { text: "Hello" });
} catch (error) {
  if (error instanceof AuthenticationError) {
    // Invalid bot token
  } else if (error instanceof ChatNotFoundError) {
    // Chat/channel not found
  } else if (error instanceof NetworkError) {
    // Network connectivity issue
  } else if (error instanceof APICallError) {
    // General API error with statusCode
    console.log(error.statusCode);
  }
}

// Wrap external errors with context
try {
  await externalOperation();
} catch (error) {
  throw wrapError(error, ErrorCode.EXTERNAL_API_ERROR, {
    context: { operation: "externalOperation" }
  });
}

// Available error codes
enum ErrorCode {
  UNKNOWN = "UNKNOWN",
  CONFIGURATION = "CONFIGURATION_ERROR",
  ADAPTER_NOT_FOUND = "ADAPTER_NOT_FOUND",
  ADAPTER_NOT_INITIALIZED = "ADAPTER_NOT_INITIALIZED",
  CAPABILITY_NOT_SUPPORTED = "CAPABILITY_NOT_SUPPORTED",
  MESSAGE_NOT_FOUND = "MESSAGE_NOT_FOUND",
  CHAT_NOT_FOUND = "CHAT_NOT_FOUND",
  USER_NOT_FOUND = "USER_NOT_FOUND",
  FILE_NOT_FOUND = "FILE_NOT_FOUND",
  FILE_TOO_LARGE = "FILE_TOO_LARGE",
  INVALID_MEDIA = "INVALID_MEDIA",
  RATE_LIMIT = "RATE_LIMIT_ERROR",
  NETWORK = "NETWORK_ERROR",
  AUTHENTICATION = "AUTHENTICATION_ERROR",
  PERMISSION = "PERMISSION_ERROR",
  VALIDATION = "VALIDATION_ERROR",
  API_CALL = "API_CALL_ERROR",
}
```

## 🎯 Context Layer (Beta)

The Context layer provides a unified message context abstraction that simplifies cross-platform bot development:

```typescript
import { SDK, createContext, OmnichatContext } from "@omnichat/core";

const sdk = new SDK({ /* config */ });
await sdk.init();

// Listen for messages with context
sdk.on(async (message) => {
  // Create context from message
  const ctx = createContext(sdk.getAdapter("telegram"), message);

  // Unified API - works the same on all platforms
  await ctx.reply("Hello!");           // Reply to message
  await ctx.react("👍");               // Add reaction
  await ctx.typing();                  // Send typing indicator

  // Access message properties
  console.log(ctx.text);               // Message text
  console.log(ctx.from.name);          // Sender name
  console.log(ctx.chatId);             // Chat ID

  // Platform-specific extensions (TypeScript type narrowing)
  if (ctx.telegram) {
    await ctx.telegram.answerCallbackQuery("Got it!");
  }
  if (ctx.discord) {
    await ctx.discord.addRoles(["member"]);
  }
});
```

## 📋 Unified Command Registry

The Command Registry provides a unified way to define and manage commands across all platforms:

```typescript
import {
  CommandRegistry,
  TelegramCommandAdapter,
  DiscordCommandAdapter,
  type UnifiedCommand,
} from "@omnichat/core";

// 定义命令 - 一次定义，多处使用
const commands: UnifiedCommand[] = [
  {
    name: "ping",
    description: "检查机器人响应",
    handler: async (ctx) => {
      await ctx.reply({ text: "Pong!" });
    },
    aliases: ["p"],
    cooldown: 5000, // 5秒冷却
  },
  {
    name: "poll",
    description: "创建投票",
    options: [
      {
        name: "question",
        type: "string",
        description: "投票问题",
        required: true,
      },
    ],
    handler: async (ctx) => {
      const question = ctx.options?.question;
      await ctx.reply({ text: `投票: ${question}` });
    },
  },
  {
    name: "keyboard",
    description: "自定义键盘",
    platforms: ["telegram"], // 仅 Telegram 可用
    handler: async (ctx) => {
      // Telegram 专属逻辑
    },
  },
];

// 创建命令注册表
const registry = new CommandRegistry({
  prefix: "/",
  enableHelp: true,
});

// 注册命令
await registry.registerAll(commands);

// 转换为平台格式
const telegramCommands = TelegramCommandAdapter.toTelegramCommands(commands);
const discordCommands = DiscordCommandAdapter.toDiscordCommands(commands);

// 注册到各平台
await telegramAdapter.registerCommands(telegramCommands);
await discordAdapter.registerCommands(discordCommands);
```

### Command Registry 功能

| 功能 | 说明 |
|------|------|
| `register(command)` | 注册单个命令 |
| `registerAll(commands)` | 批量注册命令 |
| `get(name)` | 按名称或别名获取命令 |
| `unregister(name)` | 注销命令 |
| `generateHelpText()` | 自动生成帮助文本 |
| 冷却时间 | 支持命令级别的冷却 |
| 别名支持 | 一个命令多个触发词 |
| 平台过滤 | 通过 `platforms` 属性限制平台 |

## 🎛️ Unified Interaction System

The Interaction Registry provides unified handling for buttons, select menus, and modals:

```typescript
import {
  InteractionRegistry,
  button,
  selectMenu,
  response,
} from "@omnichat/core";

const interactionRegistry = new InteractionRegistry();

// 注册按钮处理器
interactionRegistry.onButton("poll_vote_*", async (ctx) => {
  const optionIndex = ctx.customId.split("_")[2];
  await ctx.reply({
    text: `你投给了选项 ${parseInt(optionIndex) + 1}`,
    ephemeral: true, // Discord 专属：仅用户可见
  });
});

// 等待特定交互
const buttonClick = await interactionRegistry.waitForButton("confirm", {
  timeout: 30000,
});
```

### 平台能力对照

| 功能 | Telegram | Discord |
|------|----------|---------|
| 按钮 | ✅ | ✅ |
| 下拉菜单 | ❌ | ✅ |
| 模态框 | ❌ | ✅ |
| 临时消息 | ❌ | ✅ |
| 交互超时 | 无 | 3秒 |

### 使用构建器

```typescript
import { button, selectMenu, response } from "@omnichat/core";

// 构建按钮
const yesBtn = button("confirm_yes", "✅ 确认")
  .primary()
  .build();

const noBtn = button("confirm_no", "❌ 取消")
  .danger()
  .build();

// 发送带按钮的消息
await ctx.reply({
  text: "确认操作？",
  buttons: [[yesBtn, noBtn]],
});
```

### Context Properties

| Property | Type | Description |
|----------|------|-------------|
| `platform` | `string` | Platform identifier |
| `messageId` | `string` | Message ID |
| `chatId` | `string` | Chat/channel ID |
| `from` | `ContextUser` | Message sender |
| `text` | `string?` | Text content (if text message) |
| `media` | `ContextMedia?` | Media content (if media message) |
| `chat` | `ContextChat?` | Chat information |
| `isReply` | `boolean?` | Whether this is a reply |
| `isForwarded` | `boolean?` | Whether this is forwarded |

### Context Methods

| Method | Description |
|--------|-------------|
| `reply(content, options?)` | Reply to this message |
| `edit(newContent)` | Edit this message |
| `delete()` | Delete this message |
| `react(emoji)` | Add reaction |
| `typing()` | Send typing indicator |
| `sendText(text)` | Send text (shorthand) |
| `sendPhoto(url, caption?)` | Send photo (shorthand) |

### Message Types

The SDK supports various message types beyond text and media:

```typescript
// Message type is automatically detected
message.type // "text" | "media" | "sticker" | "voice" | "location" | "contact" | "poll" | "game"

// Access type-specific content
if (message.content.contact) {
  console.log(message.content.contact.phoneNumber);
  console.log(message.content.contact.firstName);
}

if (message.content.location) {
  console.log(message.content.location.latitude);
  console.log(message.content.location.longitude);
  console.log(message.content.location.title); // For venues
}
```

## 🔧 Middleware System

The SDK provides a composable middleware system for message processing. Built-in middleware includes session management, rate limiting, and more.

```typescript
import {
  createSessionMiddleware,
  createRateLimitMiddleware,
  composeMiddleware
} from "@omnichat/core";

// Create middleware instances
const sessionMiddleware = createSessionMiddleware({
  enabled: true,
  ttl: 60 * 60 * 1000, // 1 hour
});

const rateLimitMiddleware = createRateLimitMiddleware({
  enabled: true,
  maxRequests: 20,
  windowMs: 60 * 1000, // 1 minute
});

// Compose middleware
const middleware = composeMiddleware([
  rateLimitMiddleware,
  sessionMiddleware,
]);

// Use in message handler
sdk.on(async (message) => {
  const ctx = createContext(sdk.getAdapter("telegram"), message);

  // Run through middleware pipeline
  await middleware(ctx, async () => {
    // Your handler logic here
    console.log(ctx.session); // Session data attached by sessionMiddleware
  });
});

// Clean up middleware when shutting down
sessionMiddleware.destroy();  // Clear session store and timers
rateLimitMiddleware.destroy(); // Clear cleanup timers
```

### Available Middleware

| Middleware | Description |
|------------|-------------|
| `createSessionMiddleware` | User session management with TTL |
| `createRateLimitMiddleware` | Rate limiting per user/chat |
| `createSlidingWindowRateLimitMiddleware` | More accurate rate limiting |

## 🎛️ Capability Detection

```typescript
// Check platform capabilities
const caps = sdk.getCapabilities("telegram");
console.log(caps.conversation.reply);  // true

// Check specific capability
const canReply = sdk.hasCapability("telegram", "conversation", "reply");  // true

// Get all platforms with a capability
const platformsWithButtons = sdk.getAdaptersByCapability("interaction", "buttons");
// ["telegram", "discord"]
```

## 🔌 Creating a Custom Adapter

The SDK provides a `BaseAdapter` class that handles common functionality like initialization state management, logging, event listener cleanup, and message callbacks.

```typescript
import { BaseAdapter, FullAdapter, AdapterConfig, LogLevel } from "@omnichat/core";
import type { SendContent, SendOptions, SendResult, Capabilities } from "@omnichat/core";

class MyAdapter extends BaseAdapter implements FullAdapter {
  readonly platform = "myplatform";

  constructor(logLevel?: LogLevel) {
    super(logLevel);
  }

  protected override async onInit(config: AdapterConfig): Promise<void> {
    // Validate required config
    this.requireConfigKey(config, 'apiKey', 'API key is required');

    // Initialize your platform client here
    this.logger.info("Initializing adapter...");
  }

  protected override async onDestroy(): Promise<void> {
    // Clean up resources (stop polling, disconnect, etc.)
    this.logger.info("Destroying adapter...");
  }

  async send(target: string, content: SendContent, options?: SendOptions): Promise<SendResult> {
    this.requireInitialized();

    return {
      platform: this.platform,
      messageId: "123",
      chatId: target,
      timestamp: Date.now(),
    };
  }

  protected capabilities: Capabilities = {
    base: { sendText: true, sendMedia: false, receive: true },
    conversation: { reply: false, edit: false, delete: false, threads: false, quote: false },
    interaction: { buttons: false, polls: false, reactions: false, stickers: false, effects: false },
    discovery: { history: false, search: false, pins: false, memberInfo: false, channelInfo: false },
    management: { kick: false, ban: false, mute: false, timeout: false, channelCreate: false, channelEdit: false, channelDelete: false, permissions: false },
  };
}
```

## 📝 Logging

```typescript
import { Logger, LogLevel } from "@omnichat/core";

const logger = new Logger("MyBot", LogLevel.DEBUG);

logger.debug("Detailed debugging info");
logger.info("General information");
logger.warn("Warning message");
logger.error("Error occurred", error);

// Create child loggers
const childLogger = logger.child("Database");
childLogger.info("Connected to database");

// Change log level
logger.setLevel(LogLevel.ERROR);
```

## 🔑 获取 Bot Token

### Telegram
1. 找到 [@BotFather](https://t.me/BotFather)
2. 发送 `/newbot` 创建新 bot
3. 复制获得的 token

### Discord
1. 访问 [Discord Developer Portal](https://discord.com/developers/applications)
2. 创建新应用程序
3. 创建 bot 并获取 token
4. 启用 Message Content Intent
5. 记录 Application ID（作为 CLIENT_ID）

## 🛠️ Development

```bash
# Install dependencies
pnpm install

# Build all packages
pnpm build

# Run tests
pnpm test

# Run integration tests (requires API tokens)
TELEGRAM_BOT_TOKEN=xxx TELEGRAM_CHAT_ID=xxx pnpm vitest run --config vitest.integration.config.ts

# Run examples
./bot.sh start
```

## 🧪 Testing

### Unit Tests

```bash
pnpm test
```

### Integration Tests

Integration tests require real API tokens:

```bash
# Telegram integration tests
TELEGRAM_BOT_TOKEN=xxx TELEGRAM_CHAT_ID=xxx TELEGRAM_USER_ID=xxx \
  pnpm vitest run packages/adapters/telegram/integration/ --config vitest.integration.config.ts

# Discord integration tests
DISCORD_BOT_TOKEN=xxx DISCORD_CHANNEL_ID=xxx DISCORD_GUILD_ID=xxx \
  pnpm vitest run packages/adapters/discord/integration/ --config vitest.integration.config.ts
```

## 📂 Project Structure

```
omnichat/
├── bot.sh              # Bot 管理脚本
├── packages/
│   ├── core/           # Core SDK
│   │   ├── src/
│   │   │   ├── core/          # SDK 核心逻辑
│   │   │   ├── models/        # 统一模型定义
│   │   │   ├── commands/      # 🆕 统一命令注册表
│   │   │   │   ├── types.ts
│   │   │   │   ├── registry.ts
│   │   │   │   └── platform-adapter.ts
│   │   │   ├── interactions/  # 🆕 统一交互系统
│   │   │   │   ├── types.ts
│   │   │   │   └── registry.ts
│   │   │   ├── utils/         # 工具函数
│   │   │   └── index.ts       # 公共 API 导出
│   │   └── package.json
│   ├── adapters/       # Platform adapters
│   │   ├── telegram/          # Telegram 适配器 (50+ 方法)
│   │   │   ├── src/
│   │   │   │   ├── adapter.ts
│   │   │   │   └── adapter.test.ts
│   │   │   └── integration/   # 集成测试
│   │   └── discord/           # Discord 适配器 (40+ 方法)
│   │       ├── src/
│   │       │   ├── adapter.ts
│   │       │   └── adapter.test.ts
│   │       └── integration/   # 集成测试
│   └── examples/       # Usage examples
│       └── src/
│           └── bots/
│               └── group-assistant/  # 统一 Bot 示例
│                   ├── index.ts           # 主入口
│                   ├── unified-commands.ts # 🆕 统一命令定义
│                   ├── handlers/          # 处理器
│                   └── services/          # 服务层
├── package.json
├── pnpm-workspace.yaml
├── vitest.config.ts           # 单元测试配置
└── vitest.integration.config.ts # 集成测试配置
```

## 🎛️ Capabilities System

Each adapter exposes its capabilities through `getCapabilities()`:

```typescript
const caps = adapter.getCapabilities();
// Returns:
{
  base: { sendText, sendMedia, receive },
  conversation: { reply, edit, delete, threads, quote },
  interaction: { buttons, polls, reactions, stickers, effects, chatAction },
  discovery: { history, search, pins, memberInfo, channelInfo },
  management: { kick, ban, mute, timeout, channelCreate, channelEdit, channelDelete, permissions },
  advanced: { webhooks, threads, roles, invites, ... }
}
```

### Platform-Specific Capabilities

| Capability | Telegram | Discord |
|------------|----------|---------|
| `discovery.pins` | ❌ | ✅ |
| `management.timeout` | ✅ | ✅ |
| `advanced.webhooks` | ❌ | ❌ |
| `interaction.chatAction` | ✅ | ✅ (typing only) |

Check capabilities at runtime:

```typescript
if (sdk.hasCapability("telegram", "interaction", "polls")) {
  await sdk.sendPoll("telegram", chatId, { question: "...", options: [...] });
}
```

### Chat Actions (Typing Indicators)

```typescript
// Send typing indicator
await adapter.sendChatAction?.(chatId, "typing");

// Telegram supports additional actions
await adapter.sendChatAction?.(chatId, "upload_photo");
await adapter.sendChatAction?.(chatId, "upload_video");
// Discord only supports "typing"
```

## 📄 License

MIT

---

Made with ❤️ for the universal messaging future
