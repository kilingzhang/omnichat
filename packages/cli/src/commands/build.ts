/**
 * Build Command
 *
 * Builds the project for production.
 */

import { Command } from "commander";
import chalk from "chalk";
import ora from "ora";
import { execa } from "execa";
import path from "path";
import fs from "fs-extra";

export const buildCommand = new Command("build")
  .description("Build the project for production")
  .option("-o, --output <dir>", "Output directory", "dist")
  .option("--minify", "Minify the output", false)
  .action(async (options: { output: string; minify: boolean }) => {
    try {
      // Check if we're in an Omnichat project
      const tsconfigPath = path.join(process.cwd(), "tsconfig.json");

      if (!(await fs.pathExists(tsconfigPath))) {
        console.log(chalk.red("No tsconfig.json found. Are you in an Omnichat project?"));
        process.exit(1);
      }

      const spinner = ora("Building project...").start();

      // Run TypeScript compiler
      await execa("npx", ["tsc"], {
        cwd: process.cwd(),
        stdio: "pipe",
      });

      spinner.succeed(chalk.green("Build complete!"));

      console.log("\n" + chalk.cyan("Output:"));
      console.log(chalk.gray(`  ${path.join(process.cwd(), options.output)}`));

      console.log("\n" + chalk.cyan("To start the production server:"));
      console.log(chalk.gray("  pnpm start"));

    } catch (error) {
      console.error(chalk.red("Build failed:"), error);
      process.exit(1);
    }
  });
