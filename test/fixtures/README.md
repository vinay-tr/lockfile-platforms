# Fixtures

Every lockfile here was written by the real package manager, not by hand.

| Folder | How it was made |
| --- | --- |
| `npm-mac-only` | npm 10.8.2, `npm install --os=darwin --cpu=arm64`, delete `package-lock.json`, run the same install again with `node_modules` still there. This reproduces npm/cli#4828. |
| `npm-complete` | npm 11.19.0, `npm install --package-lock-only` |
| `pnpm-complete`, `pnpm8-complete` | pnpm 10 (lockfile 9.0) and pnpm 8 (lockfile 6.0), `pnpm install --lockfile-only` |
| `pnpm-ignored` | pnpm 10 with `ignoredOptionalDependencies: ["@esbuild/linux-*"]` |
| `pnpm-darwin-only` | pnpm 12 with `supportedArchitectures.resolve: [darwin-arm64]` |
| `pnpm13-complete`, `pnpm13-darwin-only` | pnpm 12 with the experimental `lockfile.format: v13`, without and with the `resolve` setting above |
| `yarn-classic-complete` | Yarn 1.22.22, `yarn install` |
| `yarn-berry-complete` | Yarn 4, `yarn install --mode=update-lockfile` |

The packages listed in them are never installed by the tests.
