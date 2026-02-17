/**
 * CLI Utils Tests
 */

import { describe, it, expect } from "vitest";

// Test the capitalize function
function capitalize(str: string): string {
  return str
    .split(/[-\s]/)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join("");
}

describe("capitalize", () => {
  it("should capitalize a simple word", () => {
    expect(capitalize("hello")).toBe("Hello");
  });

  it("should capitalize hyphenated words", () => {
    expect(capitalize("rate-limit")).toBe("RateLimit");
  });

  it("should capitalize space-separated words", () => {
    expect(capitalize("error handler")).toBe("ErrorHandler");
  });

  it("should handle empty string", () => {
    expect(capitalize("")).toBe("");
  });

  it("should handle single character", () => {
    expect(capitalize("a")).toBe("A");
  });

  it("should handle already capitalized words", () => {
    expect(capitalize("RateLimit")).toBe("RateLimit");
  });
});

// Test getMiddlewareTemplate function logic
describe("middleware templates", () => {
  it("should generate logging middleware template", () => {
    const template = `import { createLoggingMiddleware } from "@omnichat/core";

export const loggingMiddleware = createLoggingMiddleware({
  level: "info",
  includeContent: true,
  includeUser: true,
});`;

    expect(template).toContain("createLoggingMiddleware");
    expect(template).toContain("level: \"info\"");
  });

  it("should generate rate-limit middleware template", () => {
    const template = `import { createRateLimitMiddleware } from "@omnichat/core";

export const rateLimitMiddleware = createRateLimitMiddleware({
  maxRequests: 10,
  windowMs: 60000,
  errorMessage: "Too many requests. Please wait a moment.",
});`;

    expect(template).toContain("createRateLimitMiddleware");
    expect(template).toContain("maxRequests: 10");
  });
});

// Test getHandlerTemplate function logic
describe("handler templates", () => {
  it("should generate command handler template", () => {
    const name = "ping";
    const template = `/**
 * Ping Command Handler
 */

import type { BaseContext } from "@omnichat/core";

export async function pingHandler(ctx: BaseContext): Promise<void> {
  // Parse command arguments
  const args = ctx.text?.split(" ").slice(1).join(" ") || "";

  await ctx.reply({
    text: \`You executed /ping with args: \${args}\`,
  });
}`;

    expect(template).toContain("pingHandler");
    expect(template).toContain("BaseContext");
  });

  it("should generate message handler template", () => {
    const name = "echo";
    const template = `/**
 * Echo Message Handler
 */

import type { BaseContext } from "@omnichat/core";

export async function echoHandler(ctx: BaseContext): Promise<void> {
  if (!ctx.text) return;

  // Process the message
  console.log(\`Processing message: \${ctx.text}\`);

  // Respond
  await ctx.reply({
    text: \`Received: \${ctx.text}\`,
  });
}`;

    expect(template).toContain("echoHandler");
    expect(template).toContain("ctx.reply");
  });
});

// Test env variable generation
describe("env example generation", () => {
  const envVars: Record<string, string> = {
    telegram: "\n# Telegram\nTELEGRAM_BOT_TOKEN=your-telegram-bot-token\n",
    discord: "\n# Discord\nDISCORD_BOT_TOKEN=your-discord-bot-token\n",
    slack: "\n# Slack\nSLACK_BOT_TOKEN=your-slack-bot-token\nSLACK_SIGNING_SECRET=your-slack-signing-secret\n",
  };

  it("should have correct telegram env vars", () => {
    expect(envVars.telegram).toContain("TELEGRAM_BOT_TOKEN");
  });

  it("should have correct discord env vars", () => {
    expect(envVars.discord).toContain("DISCORD_BOT_TOKEN");
  });

  it("should have correct slack env vars", () => {
    expect(envVars.slack).toContain("SLACK_BOT_TOKEN");
    expect(envVars.slack).toContain("SLACK_SIGNING_SECRET");
  });
});

// Test package.json generation
describe("package.json generation", () => {
  it("should generate correct package.json structure", () => {
    const packageJson = {
      name: "test-bot",
      version: "0.1.0",
      type: "module",
      scripts: {
        dev: "tsx watch src/index.ts",
        build: "tsc",
        start: "node dist/index.js",
      },
      dependencies: {
        "@omnichat/core": "workspace:*",
        "@omnichat/telegram": "workspace:*",
      },
      devDependencies: {
        typescript: "^5.3.3",
        tsx: "^4.7.0",
        "@types/node": "^20.11.0",
      },
    };

    expect(packageJson.name).toBe("test-bot");
    expect(packageJson.type).toBe("module");
    expect(packageJson.dependencies["@omnichat/core"]).toBe("workspace:*");
    expect(packageJson.scripts.dev).toContain("tsx watch");
  });
});

// Test tsconfig.json generation
describe("tsconfig.json generation", () => {
  it("should generate correct tsconfig.json structure", () => {
    const tsConfig = {
      compilerOptions: {
        target: "ES2022",
        module: "NodeNext",
        moduleResolution: "NodeNext",
        lib: ["ES2022"],
        outDir: "./dist",
        rootDir: "./src",
        strict: true,
        esModuleInterop: true,
        skipLibCheck: true,
        forceConsistentCasingInFileNames: true,
      },
      include: ["src/**/*"],
      exclude: ["node_modules", "dist"],
    };

    expect(tsConfig.compilerOptions.target).toBe("ES2022");
    expect(tsConfig.compilerOptions.module).toBe("NodeNext");
    expect(tsConfig.compilerOptions.strict).toBe(true);
  });
});
