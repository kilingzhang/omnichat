#!/usr/bin/env node

/**
 * Omnichat CLI
 *
 * Command-line tool for creating and managing Omnichat projects.
 */

import { Command } from "commander";
import chalk from "chalk";
import { initCommand } from "./commands/init.js";
import { addCommand } from "./commands/add.js";
import { devCommand } from "./commands/dev.js";
import { buildCommand } from "./commands/build.js";

const program = new Command();

program
  .name("omnichat")
  .description("CLI tool for Omnichat - Multi-platform chat bot framework")
  .version("0.1.0");

// Register commands
program.addCommand(initCommand);
program.addCommand(addCommand);
program.addCommand(devCommand);
program.addCommand(buildCommand);

// Display banner
console.log(chalk.cyan(`
  ____                  _ _       _
 / __ \\   ___   _ __  | (_)   __| | ___
| |  | | / _ \\ | '_ \\ | | |  / _\` |/ __|
| |  | || (_) || | | || | | | (_| | |\\__
 \\____/  \\___/ |_| |_||_|_|  \\__,_||___/
`));
console.log(chalk.gray("Multi-platform chat bot framework\n"));

program.parse();
