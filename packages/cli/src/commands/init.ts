/**
 * Init Command
 *
 * Creates a new Omnichat project.
 */

import { Command } from "commander";
import chalk from "chalk";
import inquirer from "inquirer";
import ora from "ora";
import fs from "fs-extra";
import path from "path";

interface InitOptions {
  name?: string;
  platform?: string[];
  template?: string;
  typescript?: boolean;
}

export const initCommand = new Command("init")
  .description("Create a new Omnichat project")
  .argument("[name]", "Project name")
  .option("-p, --platform <platforms...>", "Platforms to support (telegram, discord, slack)")
  .option("-t, --template <template>", "Template to use (basic, advanced)", "basic")
  .option("--no-typescript", "Use JavaScript instead of TypeScript")
  .action(async (name: string | undefined, options: InitOptions) => {
    try {
      // Prompt for missing information
      const answers = await inquirer.prompt([
        {
          type: "input",
          name: "name",
          message: "Project name:",
          default: "my-omnichat-bot",
          when: !name,
        },
        {
          type: "checkbox",
          name: "platforms",
          message: "Select platforms to support:",
          choices: [
            { name: "Telegram", value: "telegram", checked: true },
            { name: "Discord", value: "discord", checked: true },
            { name: "Slack", value: "slack" },
          ],
          when: !options.platform || options.platform.length === 0,
        },
        {
          type: "list",
          name: "template",
          message: "Select a template:",
          choices: [
            { name: "Basic - Simple echo bot", value: "basic" },
            { name: "Advanced - With middleware and commands", value: "advanced" },
            { name: "Minimal - Empty project", value: "minimal" },
          ],
          default: "basic",
          when: !options.template,
        },
      ]);

      const projectName = name || answers.name;
      const platforms = options.platform || answers.platforms || ["telegram"];
      const template = options.template || answers.template || "basic";
      const typescript = options.typescript !== false;

      const projectPath = path.join(process.cwd(), projectName);

      // Check if directory exists
      if (await fs.pathExists(projectPath)) {
        console.log(chalk.red(`Directory "${projectName}" already exists.`));
        process.exit(1);
      }

      // Create project
      const spinner = ora("Creating project...").start();

      await createProject(projectPath, {
        name: projectName,
        platforms,
        template,
        typescript,
      });

      spinner.succeed(chalk.green("Project created successfully!"));

      // Show next steps
      console.log("\n" + chalk.cyan("Next steps:"));
      console.log(chalk.gray(`  cd ${projectName}`));
      console.log(chalk.gray("  pnpm install"));
      console.log(chalk.gray("  pnpm dev"));
      console.log("\n" + chalk.cyan("Documentation:"));
      console.log(chalk.gray("  https://github.com/omnichat/omnichat#readme"));

    } catch (error) {
      console.error(chalk.red("Failed to create project:"), error);
      process.exit(1);
    }
  });

async function createProject(
  projectPath: string,
  options: {
    name: string;
    platforms: string[];
    template: string;
    typescript: boolean;
  }
): Promise<void> {
  const { name, platforms } = options;

  // Create directory structure
  await fs.ensureDir(projectPath);
  await fs.ensureDir(path.join(projectPath, "src"));
  await fs.ensureDir(path.join(projectPath, "src/handlers"));
  await fs.ensureDir(path.join(projectPath, "src/middleware"));

  // Create package.json
  const packageJson = {
    name,
    version: "0.1.0",
    type: "module",
    scripts: {
      dev: "tsx watch src/index.ts",
      build: "tsc",
      start: "node dist/index.js",
    },
    dependencies: {
      "@omnichat/core": "workspace:*",
    },
    devDependencies: {
      typescript: "^5.3.3",
      tsx: "^4.7.0",
      "@types/node": "^20.11.0",
    },
  };

  // Add platform adapters
  for (const platform of platforms) {
    (packageJson.dependencies as Record<string, string>)[`@omnichat/${platform}`] = "workspace:*";
  }

  await fs.writeJson(path.join(projectPath, "package.json"), packageJson, { spaces: 2 });

  // Create tsconfig.json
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

  await fs.writeJson(path.join(projectPath, "tsconfig.json"), tsConfig, { spaces: 2 });

  // Create main source file based on template
  await createMainFile(projectPath, options);

  // Create .env.example
  await createEnvExample(projectPath, platforms);

  // Create README
  await createReadme(projectPath, options);

  // Create .gitignore
  await fs.writeFile(
    path.join(projectPath, ".gitignore"),
    `node_modules/
dist/
.env
*.log
.DS_Store
`
  );
}

async function createMainFile(
  projectPath: string,
  options: { name: string; platforms: string[]; template: string; typescript: boolean }
): Promise<void> {
  const { platforms, template } = options;
  const ext = "ts";

  let content = "";

  if (template === "minimal") {
    content = `import { SDK } from "@omnichat/core";

const sdk = new SDK({
  adapters: {
    // Add your adapters here
  },
});

async function main() {
  await sdk.init();
  console.log("Bot started!");
}

main().catch(console.error);
`;
  } else if (template === "basic") {
    content = `import { SDK } from "@omnichat/core";
${platforms.includes("telegram") ? 'import { TelegramAdapter } from "@omnichat/telegram";' : ""}
${platforms.includes("discord") ? 'import { DiscordAdapter } from "@omnichat/discord";' : ""}
${platforms.includes("slack") ? 'import { SlackAdapter } from "@omnichat/slack";' : ""}

const sdk = new SDK({
  adapters: {
${platforms.includes("telegram") ? `    telegram: {
      class: TelegramAdapter,
      config: {
        token: process.env.TELEGRAM_BOT_TOKEN!,
      },
    },` : ""}
${platforms.includes("discord") ? `    discord: {
      class: DiscordAdapter,
      config: {
        token: process.env.DISCORD_BOT_TOKEN!,
      },
    },` : ""}
${platforms.includes("slack") ? `    slack: {
      class: SlackAdapter,
      config: {
        token: process.env.SLACK_BOT_TOKEN!,
        signingSecret: process.env.SLACK_SIGNING_SECRET!,
      },
    },` : ""}
  },
});

// Register context handler (recommended way)
sdk.onContext(async (ctx) => {
  console.log(\`Received message from \${ctx.platform}: \${ctx.text || "(media)"}\`);

  // Echo back the message
  if (ctx.text) {
    await ctx.reply({ text: \`You said: \${ctx.text}\` });
  }
});

async function main() {
  await sdk.init();
  console.log("🤖 Omnichat bot is running!");
  console.log("Connected platforms:", [...sdk.getAdapters().keys()].join(", "));
}

main().catch(console.error);
`;
  } else if (template === "advanced") {
    content = `import { SDK, type ContextMiddleware } from "@omnichat/core";
import {
  createLoggingMiddleware,
  createRateLimitMiddleware,
  createSessionMiddleware,
  createErrorHandlerMiddleware,
} from "@omnichat/core";
${platforms.includes("telegram") ? 'import { TelegramAdapter } from "@omnichat/telegram";' : ""}
${platforms.includes("discord") ? 'import { DiscordAdapter } from "@omnichat/discord";' : ""}

// Build middleware chain
const middlewares: ContextMiddleware[] = [
  createLoggingMiddleware({ level: "info" }),
  createRateLimitMiddleware({ maxRequests: 10, windowMs: 60000 }),
  createSessionMiddleware({ ttl: 3600000 }),
  createErrorHandlerMiddleware({
    sendErrorMessage: true,
    errorMessage: "Something went wrong. Please try again.",
  }),
];

const sdk = new SDK({
  adapters: {
${platforms.includes("telegram") ? `    telegram: {
      class: TelegramAdapter,
      config: {
        token: process.env.TELEGRAM_BOT_TOKEN!,
      },
    },` : ""}
${platforms.includes("discord") ? `    discord: {
      class: DiscordAdapter,
      config: {
        token: process.env.DISCORD_BOT_TOKEN!,
      },
    },` : ""}
  },
});

// Register middleware with SDK
for (const middleware of middlewares) {
  sdk.use(middleware);
}

// Register context handler
sdk.onContext(async (ctx) => {
  console.log(\`Processing: \${ctx.text}\`);

  // Command handling
  if (ctx.text?.startsWith("/start")) {
    await ctx.reply({ text: "Welcome! Send me a message and I'll echo it back." });
    return;
  }

  if (ctx.text?.startsWith("/help")) {
    await ctx.reply({ text: "Available commands:\\n/start - Start the bot\\n/help - Show this help" });
    return;
  }

  // Echo
  if (ctx.text) {
    await ctx.reply({ text: \`Echo: \${ctx.text}\` });
  }
});

async function main() {
  await sdk.init();
  console.log("🤖 Omnichat bot is running!");
  console.log("Connected platforms:", [...sdk.getAdapters().keys()].join(", "));
}

main().catch(console.error);
`;
  }

  await fs.writeFile(path.join(projectPath, `src/index.${ext}`), content);
}

async function createEnvExample(
  projectPath: string,
  platforms: string[]
): Promise<void> {
  let content = "# Omnichat Bot Configuration\n\n";

  if (platforms.includes("telegram")) {
    content += "# Telegram\n";
    content += "TELEGRAM_BOT_TOKEN=your-telegram-bot-token\n\n";
  }

  if (platforms.includes("discord")) {
    content += "# Discord\n";
    content += "DISCORD_BOT_TOKEN=your-discord-bot-token\n\n";
  }

  if (platforms.includes("slack")) {
    content += "# Slack\n";
    content += "SLACK_BOT_TOKEN=your-slack-bot-token\n";
    content += "SLACK_SIGNING_SECRET=your-slack-signing-secret\n\n";
  }

  await fs.writeFile(path.join(projectPath, ".env.example"), content);
}

async function createReadme(
  projectPath: string,
  options: { name: string; platforms: string[]; template: string }
): Promise<void> {
  const { name, platforms, template } = options;

  const content = `# ${name}

A multi-platform chat bot built with Omnichat.

## Supported Platforms

${platforms.map((p) => `- ${p.charAt(0).toUpperCase() + p.slice(1)}`).join("\n")}

## Setup

1. Install dependencies:
   \`\`\`bash
   pnpm install
   \`\`\`

2. Copy \`.env.example\` to \`.env\` and fill in your credentials:
   \`\`\`bash
   cp .env.example .env
   \`\`\`

3. Start the development server:
   \`\`\`bash
   pnpm dev
   \`\`\`

## Project Structure

\`\`\`
src/
├── index.ts          # Main entry point
├── handlers/         # Message handlers
└── middleware/       # Custom middleware
\`\`\`

## Template: ${template}

${template === "basic" ? "A simple echo bot that responds to messages." : ""}
${template === "advanced" ? "Includes middleware (logging, rate limiting, sessions) and command handling." : ""}
${template === "minimal" ? "Empty project structure for you to build upon." : ""}

## Documentation

- [Omnichat Documentation](https://github.com/omnichat/omnichat#readme)
- [API Reference](https://github.com/omnichat/omnichat/wiki)

## License

MIT
`;

  await fs.writeFile(path.join(projectPath, "README.md"), content);
}
