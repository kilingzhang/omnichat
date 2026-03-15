# AGENTS.md

## Cursor Cloud specific instructions

### Project Overview

Omnichat is a pnpm workspace monorepo (pnpm@8.15.0, Node.js v22) containing an omnichannel messaging SDK with packages: `@omnichat/core`, `@omnichat/telegram`, `@omnichat/discord`, `@omnichat/cli`, and `@omnichat/example`. See `README.md` for full documentation.

### Build Order Caveat

The root `pnpm build` script uses filter `'./packages/*'` which **does not** match adapter packages under `packages/adapters/*`. You must build adapters first:

```bash
pnpm -r --filter '@omnichat/telegram' --filter '@omnichat/discord' run build
pnpm build
```

### Lint

`pnpm lint` requires an ESLint config file (`.eslintrc.*` or `eslint.config.*`) which does not currently exist in the repo. The lint script will fail until one is added.

### Testing

- **Unit tests:** `pnpm test` — runs all unit tests via Vitest (root `vitest.config.ts`).
- **Integration tests:** Require real API tokens (`TELEGRAM_BOT_TOKEN`, `DISCORD_BOT_TOKEN`, etc.) set as env vars. See `README.md` for details.

### Running the Example Bot

The example bot (`@omnichat/example`) requires a `BOTS` environment variable with JSON-formatted bot configs including API tokens. Without tokens it exits immediately with a config error — this is expected behavior. See `README.md` § "配置环境变量" for format.

### Module Resolution

pnpm strict mode means workspace packages are only resolvable from packages that declare them as dependencies. To run TypeScript files that import `@omnichat/core`, execute from within a package directory (e.g., `packages/examples/`) that lists it as a dependency.
