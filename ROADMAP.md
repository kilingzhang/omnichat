# Omnichat Roadmap

## 当前版本: v0.1.x

### 状态：Phase 5 生态系统进行中 🚧

已完成 Adapter、Context、Middleware、Filter Query 四层核心架构 + CLI 工具。

---

## Phase 1: Adapter 层 ✅ 已完成

**目标**: 提供统一的底层 API 抽象

### 已完成
- [x] 统一 Adapter 接口定义
- [x] Capabilities 能力系统
- [x] Telegram 适配器 (50+ 方法)
- [x] Discord 适配器 (40+ 方法)
- [x] Slack 适配器
- [x] 单元测试覆盖 (1208 tests)
- [x] 集成测试框架
- [x] 完善错误处理 - ErrorCode 枚举、错误链、上下文
- [x] 优化类型定义 - 整理导出
- [x] 文件上传/下载统一接口 - FileAdapter
- [x] 文档完善 - README 更新

---

## Phase 2: Context 层 ✅ 已完成

**目标**: 提供统一的消息上下文抽象

### 已完成
- [x] Context 接口定义 (types.ts)
- [x] BaseContext 基类实现
- [x] Context 工厂函数
- [x] TelegramContext 扩展实现 (answerCallbackQuery, editInlineKeyboard, sendDice 等)
- [x] DiscordContext 扩展实现 (addRoles, createThread, sendEmbed, pin/unpin 等)
- [x] 平台注册机制 (register.ts)
- [x] 单元测试 (57 tests for Context)
- [x] 示例代码 (packages/examples/src/bots/context-bot/)

### 实际 API
```typescript
interface OmnichatContext extends BaseContext {
  // 通用属性
  readonly platform: string;
  readonly messageId: string;
  readonly chatId: string;
  readonly from: ContextUser;
  readonly text?: string;
  readonly media?: ContextMedia;

  // 通用方法
  reply(content: SendContent, options?: SendOptions): Promise<SendResult>;
  edit(newContent: SendContent): Promise<SendResult>;
  delete(): Promise<void>;
  react(emoji: string): Promise<void>;
  typing(): Promise<void>;
  sendText(text: string): Promise<SendResult>;
  sendPhoto(url: string, caption?: string): Promise<SendResult>;

  // 平台扩展
  readonly telegram?: TelegramContextExtension;
  readonly discord?: DiscordContextExtension;
}
```

### 优势
- 用户不再关心平台差异
- 快捷方法自动适配
- 更简洁的 API
- 类型安全的平台扩展

---

## Phase 3: Middleware 层 ✅ 已完成

**目标**: 提供可组合的中间件系统

### 已完成
- [x] Middleware 类型系统 (types.ts)
- [x] MiddlewareRunner 执行器
- [x] compose() 组合函数
- [x] 条件中间件 (when, forPlatforms, forChatTypes)
- [x] timeout 中间件
- [x] errorBoundary 中间件
- [x] createLoggingMiddleware - 日志记录
- [x] createRateLimitMiddleware - 速率限制 (Token Bucket)
- [x] createSlidingWindowRateLimitMiddleware - 滑动窗口限流
- [x] createSessionMiddleware - 会话管理
- [x] createPermissionMiddleware - 权限控制
- [x] createErrorHandlerMiddleware - 错误处理
- [x] 单元测试 (28 tests)

### 实际 API
```typescript
import {
  createMiddlewareRunner,
  compose,
  when,
  forPlatforms,
  forChatTypes,
  timeout,
  errorBoundary,
  createLoggingMiddleware,
  createRateLimitMiddleware,
  createSessionMiddleware,
  createPermissionMiddleware,
  createErrorHandlerMiddleware,
} from "@omnichat/core";

// 创建中间件运行器
const runner = createMiddlewareRunner();

// 添加中间件
runner
  .use(createLoggingMiddleware({ level: "info" }))
  .use(createRateLimitMiddleware({ maxRequests: 10, windowMs: 60000 }))
  .use(createSessionMiddleware({ ttl: 3600000 }))
  .use(forPlatforms("telegram", async (ctx, next) => {
    // Telegram 专属处理
    await next();
  }))
  .use(createErrorHandlerMiddleware({
    sendErrorMessage: true,
    errorMessage: "出错了，请稍后重试"
  }));

// 条件中间件
const adminOnly = when(
  (ctx) => ctx.from.id === "admin",
  async (ctx, next) => {
    await next();
  }
);

// 组合多个中间件
const combined = compose(
  createLoggingMiddleware(),
  createRateLimitMiddleware({ maxRequests: 5, windowMs: 60000 })
);
```

### 内置中间件
- **logging** - 日志记录 (支持自定义日志函数、平台过滤)
- **rateLimit** - 速率限制 (Token Bucket / 滑动窗口)
- **session** - 会话管理 (内存存储、TTL 支持)
- **permissions** - 权限控制 (管理员、角色验证)
- **errorHandler** - 错误处理 (日志、用户通知)

---

## Phase 4: Filter Query ✅ 已完成

**目标**: 类型安全的事件过滤

### 已完成
- [x] Filter Query 类型系统 (types.ts)
- [x] FilterQueryBuilder 实现
- [x] EventEmitter 事件分发
- [x] ExtendedEventEmitter 便捷方法
- [x] 内置过滤器 (text, media, command, platform 等)
- [x] 类型守卫 (hasText, hasMedia, isPrivateChat 等)
- [x] 事件类型解析 (parseEventType, matchEventType)
- [x] 单元测试 (60 tests)

### 实际 API
```typescript
import {
  createEventEmitter,
  createExtendedEventEmitter,
  filter,
  hasText,
  hasMedia,
} from "@omnichat/core";

// 创建事件发射器
const emitter = createExtendedEventEmitter();

// 注册事件处理器
emitter.on("message:text", async (ctx) => {
  console.log("Text message:", ctx.text);
});

// 使用 Filter Query
emitter.filter("message:text")
  .platform("telegram")
  .textStartsWith("/hello")
  .do(async (ctx) => {
    await ctx.reply({ text: "Hello!" });
  });

// 便捷方法
emitter.onText(async (ctx) => {
  // ctx.text 保证存在
  await ctx.reply({ text: `You said: ${ctx.text}` });
});

emitter.onCommand("start", async (ctx) => {
  await ctx.reply({ text: "Welcome!" });
});

emitter.onPrivate(async (ctx) => {
  // 仅私聊消息
});

emitter.onGroup(async (ctx) => {
  // 仅群组消息
});

// 链式过滤
const query = filter()
  .platform(["telegram", "discord"])
  .chatType("private")
  .textContains("hello")
  .where((ctx) => ctx.from.id !== "bot");

// 类型守卫
if (hasText(ctx)) {
  // ctx.text 在这里保证是 string
  console.log(ctx.text.length);
}
```

### 事件类型
- **通用事件**: message, message:text, message:media, command, callback
- **Telegram 专属**: telegram:inline_query, telegram:callback_query
- **Discord 专属**: discord:slash_command, discord:button_click
- **Slack 专属**: slack:slash_command, slack:modal_submit

---

## Phase 5: 生态系统 🚧 进行中

**目标**: 构建完整的开发者工具链

### 已完成
- [x] CLI 工具 (@omnichat/cli)
  - [x] `omnichat init` - 创建新项目
  - [x] `omnichat add` - 添加适配器/中间件
  - [x] `omnichat dev` - 开发模式 (热重载)
  - [x] `omnichat build` - 构建生产版本
- [x] 项目模板 (basic, advanced, minimal)

### 进行中
- [ ] 更多适配器
  - [ ] 企业微信
  - [ ] 钉钉 (DingTalk)
  - [ ] 飞书 (Lark)

### 计划
- [ ] Dashboard 监控面板
- [ ] 云函数部署支持
- [ ] VS Code 插件

### CLI 使用示例
```bash
# 创建新项目
npx omnichat init my-bot

# 选择平台
? Select platforms to support: (Press <space> to select)
❯◉ Telegram
 ◉ Discord
 ◯ Slack
 ◯ WhatsApp

# 添加适配器
cd my-bot
omnichat add adapter

# 添加中间件
omnichat add middleware

# 开发模式
omnichat dev

# 构建生产版本
omnichat build
```

---

## 贡献指南

如果你对某个功能感兴趣，欢迎：
1. 在 Issues 中讨论
2. 提交 PR
3. 分享使用场景

---

## 版本策略

- **0.x.x**: 开发版本，API 可能变化
- **1.x.x**: 稳定版本，遵循语义化版本
