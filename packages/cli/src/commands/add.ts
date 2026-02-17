/**
 * Add Command
 *
 * Adds adapters, middleware, or other components to the project.
 */

import { Command } from "commander";
import chalk from "chalk";
import inquirer from "inquirer";
import ora from "ora";
import fs from "fs-extra";
import path from "path";

interface AddOptions {
  type?: string;
}

export const addCommand = new Command("add")
  .description("Add adapters, middleware, or components to your project")
  .argument("[component]", "Component to add (adapter, middleware)")
  .option("-t, --type <type>", "Specific type to add")
  .action(async (component: string | undefined, options: AddOptions) => {
    try {
      // Check if we're in an Omnichat project
      const packageJsonPath = path.join(process.cwd(), "package.json");

      if (!(await fs.pathExists(packageJsonPath))) {
        console.log(chalk.red("Not in an Omnichat project. Run this command from your project directory."));
        process.exit(1);
      }

      const packageJson = await fs.readJson(packageJsonPath);

      if (!packageJson.dependencies?.["@omnichat/core"]) {
        console.log(chalk.red("This doesn't appear to be an Omnichat project."));
        process.exit(1);
      }

      // Prompt for component type if not provided
      const answers = await inquirer.prompt([
        {
          type: "list",
          name: "component",
          message: "What would you like to add?",
          choices: [
            { name: "Platform Adapter", value: "adapter" },
            { name: "Middleware", value: "middleware" },
            { name: "Handler", value: "handler" },
          ],
          when: !component,
        },
      ]);

      const componentType = component || answers.component;

      switch (componentType) {
        case "adapter":
          await addAdapter(options.type);
          break;
        case "middleware":
          await addMiddleware(options.type);
          break;
        case "handler":
          await addHandler(options.type);
          break;
        default:
          console.log(chalk.red(`Unknown component type: ${componentType}`));
      }
    } catch (error) {
      console.error(chalk.red("Failed to add component:"), error);
      process.exit(1);
    }
  });

async function addAdapter(type?: string): Promise<void> {
  const answers = await inquirer.prompt([
    {
      type: "list",
      name: "platform",
      message: "Which platform adapter would you like to add?",
      choices: [
        { name: "Telegram", value: "telegram" },
        { name: "Discord", value: "discord" },
        { name: "Slack", value: "slack" },
      ],
      when: !type,
    },
  ]);

  const platform = type || answers.platform;
  const spinner = ora(`Adding @omnichat/${platform} adapter...`).start();

  try {
    // Check if already installed
    const packageJsonPath = path.join(process.cwd(), "package.json");
    const packageJson = await fs.readJson(packageJsonPath);

    if (packageJson.dependencies?.[`@omnichat/${platform}`]) {
      spinner.warn(chalk.yellow(`@omnichat/${platform} is already installed.`));
      return;
    }

    // Add to package.json
    packageJson.dependencies[`@omnichat/${platform}`] = "workspace:*";
    await fs.writeJson(packageJsonPath, packageJson, { spaces: 2 });

    // Update .env.example
    await updateEnvExample(platform);

    spinner.succeed(chalk.green(`Added @omnichat/${platform} adapter!`));

    console.log("\n" + chalk.cyan("Next steps:"));
    console.log(chalk.gray("  1. Run: pnpm install"));
    console.log(chalk.gray("  2. Add your credentials to .env"));
    console.log(chalk.gray(`  3. Import and configure the adapter in your code:`));
    console.log(chalk.gray(`     import { ${capitalize(platform)}Adapter } from "@omnichat/${platform}";`));

  } catch (error) {
    spinner.fail(chalk.red(`Failed to add adapter: ${error}`));
    throw error;
  }
}

async function addMiddleware(type?: string): Promise<void> {
  const answers = await inquirer.prompt([
    {
      type: "list",
      name: "middleware",
      message: "Which middleware would you like to add?",
      choices: [
        { name: "Logging", value: "logging" },
        { name: "Rate Limiting", value: "rate-limit" },
        { name: "Session", value: "session" },
        { name: "Permissions", value: "permissions" },
        { name: "Error Handler", value: "error-handler" },
        { name: "Custom (template)", value: "custom" },
      ],
      when: !type,
    },
  ]);

  const middlewareType = type || answers.middleware;

  if (middlewareType === "custom") {
    await createCustomMiddleware();
    return;
  }

  const spinner = ora(`Creating ${middlewareType} middleware...`).start();

  try {
    const middlewareDir = path.join(process.cwd(), "src/middleware");
    await fs.ensureDir(middlewareDir);

    const content = getMiddlewareTemplate(middlewareType);
    await fs.writeFile(path.join(middlewareDir, `${middlewareType}.ts`), content);

    spinner.succeed(chalk.green(`Created ${middlewareType} middleware!`));

    console.log("\n" + chalk.cyan("Usage:"));
    console.log(chalk.gray(`  import { create${capitalize(middlewareType.replace("-", " "))}Middleware } from "./middleware/${middlewareType}";`));
    console.log(chalk.gray("  runner.use(createMiddleware());"));

  } catch (error) {
    spinner.fail(chalk.red(`Failed to create middleware: ${error}`));
    throw error;
  }
}

async function addHandler(_type?: string): Promise<void> {
  const answers = await inquirer.prompt([
    {
      type: "input",
      name: "name",
      message: "Handler name:",
      default: "message",
    },
    {
      type: "list",
      name: "handlerType",
      message: "Handler type:",
      choices: [
        { name: "Message handler", value: "message" },
        { name: "Command handler", value: "command" },
        { name: "Event handler", value: "event" },
      ],
    },
  ]);

  const spinner = ora(`Creating ${answers.name} handler...`).start();

  try {
    const handlersDir = path.join(process.cwd(), "src/handlers");
    await fs.ensureDir(handlersDir);

    const content = getHandlerTemplate(answers.handlerType, answers.name);
    await fs.writeFile(path.join(handlersDir, `${answers.name}.ts`), content);

    spinner.succeed(chalk.green(`Created ${answers.name} handler!`));

    console.log("\n" + chalk.cyan("Usage:"));
    console.log(chalk.gray(`  import { ${answers.name}Handler } from "./handlers/${answers.name}";`));

  } catch (error) {
    spinner.fail(chalk.red(`Failed to create handler: ${error}`));
    throw error;
  }
}

async function createCustomMiddleware(): Promise<void> {
  const answers = await inquirer.prompt([
    {
      type: "input",
      name: "name",
      message: "Middleware name:",
      default: "custom",
    },
  ]);

  const spinner = ora(`Creating ${answers.name} middleware...`).start();

  try {
    const middlewareDir = path.join(process.cwd(), "src/middleware");
    await fs.ensureDir(middlewareDir);

    const content = `/**
 * ${capitalize(answers.name)} Middleware
 */

import type { ContextMiddleware } from "@omnichat/core";
import type { BaseContext } from "@omnichat/core";

export function create${capitalize(answers.name)}Middleware(
  options: Record<string, unknown> = {}
): ContextMiddleware {
  return async (ctx: BaseContext, next: () => Promise<void>) => {
    // Pre-processing
    console.log(\`[${capitalize(answers.name)}] Processing message from \${ctx.platform}\`);

    // Call next middleware/handler
    await next();

    // Post-processing
    console.log(\`[${capitalize(answers.name)}] Finished processing\`);
  };
}
`;

    await fs.writeFile(path.join(middlewareDir, `${answers.name}.ts`), content);

    spinner.succeed(chalk.green(`Created ${answers.name} middleware!`));

  } catch (error) {
    spinner.fail(chalk.red(`Failed to create middleware: ${error}`));
    throw error;
  }
}

async function updateEnvExample(platform: string): Promise<void> {
  const envPath = path.join(process.cwd(), ".env.example");

  if (!(await fs.pathExists(envPath))) {
    return;
  }

  let content = await fs.readFile(envPath, "utf-8");

  const envVars: Record<string, string> = {
    telegram: "\n# Telegram\nTELEGRAM_BOT_TOKEN=your-telegram-bot-token\n",
    discord: "\n# Discord\nDISCORD_BOT_TOKEN=your-discord-bot-token\n",
    slack: "\n# Slack\nSLACK_BOT_TOKEN=your-slack-bot-token\nSLACK_SIGNING_SECRET=your-slack-signing-secret\n",
  };

  if (envVars[platform] && !content.includes(envVars[platform].split("\n")[1])) {
    content += envVars[platform];
    await fs.writeFile(envPath, content);
  }
}

function getMiddlewareTemplate(type: string): string {
  const templates: Record<string, string> = {
    logging: `import { createLoggingMiddleware } from "@omnichat/core";

export const loggingMiddleware = createLoggingMiddleware({
  level: "info",
  includeContent: true,
  includeUser: true,
});
`,
    "rate-limit": `import { createRateLimitMiddleware } from "@omnichat/core";

export const rateLimitMiddleware = createRateLimitMiddleware({
  maxRequests: 10,
  windowMs: 60000, // 1 minute
  errorMessage: "Too many requests. Please wait a moment.",
});
`,
    session: `import { createSessionMiddleware } from "@omnichat/core";

export const sessionMiddleware = createSessionMiddleware({
  ttl: 3600000, // 1 hour
});
`,
    permissions: `import { createPermissionMiddleware } from "@omnichat/core";

export const permissionsMiddleware = createPermissionMiddleware({
  adminIds: ["ADMIN_USER_ID"], // Replace with actual admin IDs
  deniedMessage: "You don't have permission to use this command.",
});
`,
    "error-handler": `import { createErrorHandlerMiddleware } from "@omnichat/core";

export const errorHandlerMiddleware = createErrorHandlerMiddleware({
  sendErrorMessage: true,
  errorMessage: "Something went wrong. Please try again.",
  logErrors: true,
});
`,
  };

  return templates[type] || "";
}

function getHandlerTemplate(type: string, name: string): string {
  if (type === "command") {
    return `/**
 * ${capitalize(name)} Command Handler
 */

import type { BaseContext } from "@omnichat/core";

export async function ${name}Handler(ctx: BaseContext): Promise<void> {
  // Parse command arguments
  const args = ctx.text?.split(" ").slice(1).join(" ") || "";

  await ctx.reply({
    text: \`You executed /${name} with args: \${args}\`,
  });
}
`;
  }

  if (type === "event") {
    return `/**
 * ${capitalize(name)} Event Handler
 */

import type { BaseContext } from "@omnichat/core";

export async function ${name}Handler(ctx: BaseContext): Promise<void> {
  // Handle the event
  console.log(\`${capitalize(name)} event triggered:\`, ctx);
}
`;
  }

  return `/**
 * ${capitalize(name)} Message Handler
 */

import type { BaseContext } from "@omnichat/core";

export async function ${name}Handler(ctx: BaseContext): Promise<void> {
  if (!ctx.text) return;

  // Process the message
  console.log(\`Processing message: \${ctx.text}\`);

  // Respond
  await ctx.reply({
    text: \`Received: \${ctx.text}\`,
  });
}
`;
}

function capitalize(str: string): string {
  return str
    .split(/[-\s]/)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join("");
}
