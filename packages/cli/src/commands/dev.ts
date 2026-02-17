/**
 * Dev Command
 *
 * Starts the development server with hot reload.
 */

import { Command } from "commander";
import chalk from "chalk";
import { spawn } from "child_process";
import path from "path";
import fs from "fs-extra";

export const devCommand = new Command("dev")
  .description("Start the development server with hot reload")
  .option("-p, --port <port>", "Port to listen on", "3000")
  .option("-w, --watch", "Watch for file changes", true)
  .action(async (options: { port: string; watch: boolean }) => {
    try {
      // Check if we're in an Omnichat project
      const srcPath = path.join(process.cwd(), "src/index.ts");

      if (!(await fs.pathExists(srcPath))) {
        console.log(chalk.red("No src/index.ts found. Are you in an Omnichat project?"));
        process.exit(1);
      }

      console.log(chalk.cyan("Starting development server..."));
      console.log(chalk.gray(`Watching: ${process.cwd()}/src`));
      console.log("");

      // Start tsx watch
      const child = spawn("npx", ["tsx", "watch", "src/index.ts"], {
        cwd: process.cwd(),
        stdio: "inherit",
        shell: true,
        env: {
          ...process.env,
          NODE_ENV: "development",
          PORT: options.port,
        },
      });

      child.on("error", (error: Error) => {
        console.error(chalk.red("Failed to start:"), error);
      });

      child.on("exit", (code: number | null) => {
        if (code !== 0 && code !== null) {
          console.log(chalk.red(`Process exited with code ${code}`));
        }
      });

      // Handle Ctrl+C
      process.on("SIGINT", () => {
        child.kill();
        process.exit(0);
      });

    } catch (error) {
      console.error(chalk.red("Failed to start dev server:"), error);
      process.exit(1);
    }
  });
