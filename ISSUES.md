# Day-one issues

`publish.sh` turns each `##` section into a GitHub issue.

## Add `--format github` to annotate pull requests

In GitHub Actions, a line like `::error file=package-lock.json::message` shows up on the pull request.

Add a `--format github` option that prints one such line per missing binary. Exit codes stay the same.

Done when: a CLI test runs it on `test/fixtures/npm-mac-only` and finds 18 `::error` lines, and `--help` and the README mention it.

## Add a composite GitHub Action

Add an `action.yml` so a workflow can use `uses: vinay-tr/lockfile-platforms@v1` instead of cloning the repo.

Inputs: `path` (default `.`), `targets` and `ignore`. It should run `bin/lockfile-platforms.js` with node and pass inputs through environment variables, not by interpolating them into the script.

Done when: CI has a job that runs the action on a complete fixture, and the README example uses it.

## Support `bun.lock`

Bun's text lockfile is currently rejected with exit code 2.

Generate a `bun.lock` for the same `package.json` as `test/fixtures/npm-complete`, add it as a fixture, and add a parser in `src/lockfiles.js` that returns the same `entries` shape as the others. The binary `bun.lockb` is out of scope.

Done when: the complete fixture passes, a copy with one binary removed fails, and `src/fix.js` has a Bun command you ran on a damaged file.

## Add 32-bit ARM Linux and FreeBSD as optional targets

`--targets` accepts eight platforms. Add `linux-arm-gnu`, `linux-arm-musl` and `freebsd-x64` to `EXTRA_TARGETS` in `src/platforms.js`, then regenerate `src/known.js` with `node scripts/update-known.js`.

Done when: a test checks one of them against `test/fixtures/npm-complete`, and the default targets are unchanged.

## Add more packages to the known table

The table in `src/known.js` covers 21 packages. Good candidates are `lmdb`, `msgpackr-extract`, `@ast-grep/napi` and `oxc-transform`.

Add names to `PACKAGES` in `scripts/update-known.js` and run the script. Check that it prints a non-zero binary count for each new name.

Done when: the regenerated table is committed and `npm test` passes.

## Read nested `snapshots` in pnpm v13 lockfiles

In pnpm 12's experimental v13 format, a package installed with different peer dependencies lists the differences under `snapshots` inside its entry. `fromPnpmJson` in `src/lockfiles.js` ignores that, so optional dependencies listed only there are not seen.

Generate a lockfile with `lockfile.format: v13` that has such an entry, look at the real shape, and merge those optional dependencies.

Done when: the fixture and a test for it are in the repo.

## Add `--recursive` to find lockfiles in subfolders

Repositories with several independent projects must list every folder today. Add `--recursive` to search below the given path, skipping `node_modules` and `.git`.

Done when: a CLI test with nested folders finds each lockfile once, and results are printed in a stable order.
