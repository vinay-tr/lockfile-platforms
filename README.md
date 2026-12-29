# lockfile-platforms

Checks that your `package-lock.json`, `pnpm-lock.yaml` or `yarn.lock` includes the native binaries (esbuild, rollup, swc, sharp and the like) for every platform you deploy to.

For teams who develop on Macs or Windows and build on Linux, and have seen this in CI:

```text
Error: Cannot find module @rollup/rollup-linux-x64-gnu. npm has a bug related to optional dependencies (https://github.com/npm/cli/issues/4828).
```

It reads the lockfile and nothing else: no install, no network, no dependencies.

```text
$ node bin/lockfile-platforms.js test/fixtures/npm-mac-only
test/fixtures/npm-mac-only/package-lock.json

                  linux-x64-gnu  linux-x64-musl  linux-arm64-gnu  darwin-arm64  darwin-x64  win32-x64
  chokidar@3.6.0  -              -               -                ok            ok          -
  esbuild@0.25.0  MISSING        MISSING         MISSING          ok            MISSING     MISSING
  rollup@4.40.0   MISSING        MISSING         MISSING          ok            MISSING     MISSING
  sharp@0.34.1    MISSING        MISSING         MISSING          ok            MISSING     MISSING

18 native binaries missing from the lockfile:
  @esbuild/linux-x64@0.25.0
  @esbuild/linux-arm64@0.25.0
  ... (16 more)

Only darwin-arm64 is covered, the usual sign of https://github.com/npm/cli/issues/4828

Run again with --fix to print the command that regenerates it.
```

`-` means the package ships nothing for that platform, so nothing can be missing.

## Install and run

Needs Node 20 or newer. It is not on npm yet, so clone it:

```sh
git clone https://github.com/vinay-tr/lockfile-platforms.git
cd lockfile-platforms
node bin/lockfile-platforms.js test/fixtures/npm-mac-only   # the demo above
node bin/lockfile-platforms.js /path/to/your/project        # your own project
```

Run the tests with:

```sh
npm test
```

## Examples

**Check several projects in one tree** without listing each folder:

```sh
node bin/lockfile-platforms.js --recursive /path/to/repo
```

This checks the root and its subdirectories, skipping `node_modules`, `.git` and symbolic links encountered during the scan. Results are sorted by path, with each lockfile listed once even when the input paths overlap. Without `--recursive`, directories are checked at the top level only.

**Check only what you ship to**, for example a Mac team deploying to Alpine:

```sh
node bin/lockfile-platforms.js /path/to/your/project --targets linux-x64-musl,darwin-arm64
```

**Get the repair command.** It is printed, never run:

```text
$ node bin/lockfile-platforms.js test/fixtures/npm-mac-only --fix
...
To regenerate, run:
  npx npm@11 install --package-lock-only

Adds the missing entries and keeps your locked versions. npm older than 11.3 will not repair
the file this way; there you must delete node_modules and package-lock.json and reinstall.
```

**Fail a GitHub Actions build early**, before the install step:

```yaml
- uses: actions/checkout@v7
- run: git clone --depth 1 https://github.com/vinay-tr/lockfile-platforms.git "$RUNNER_TEMP/lockfile-platforms"
- run: node "$RUNNER_TEMP/lockfile-platforms/bin/lockfile-platforms.js" .
```

Other options: `--ignore <names>` skips packages or single binaries, `--json` prints machine-readable results, `--help` lists everything. Exit codes: `0` complete, `1` binaries missing, `2` could not check.

## What it reads

| Lockfile | Versions |
| --- | --- |
| `package-lock.json`, `npm-shrinkwrap.json` | v2, v3 |
| `pnpm-lock.yaml` | 6.0, 9.0, and pnpm 12's experimental 13.0 |
| `yarn.lock` | Yarn 1 and Yarn 4 |

Any package that declares platform-specific optional dependencies is checked. There is also a [table of well-known packages](src/known.js), generated from the npm registry, for lockfiles that lose the declaration along with the binary.

## Why this exists

With npm older than 11.3, deleting `package-lock.json` while `node_modules` is still there writes a lockfile containing only your own machine's binaries. `npm ci` from the same npm version then succeeds on Linux and the build crashes afterwards. npm 11.3 shipped [a fix](https://github.com/npm/cli/pull/8184), but lockfiles that are already damaged stay that way until someone regenerates them.

pnpm and Yarn record every platform by default. There the check catches bad merges and settings such as pnpm's `ignoredOptionalDependencies`.

### Alternatives

- [lockmatrix](https://github.com/codest0411/lockmatrix) does the same job for npm lockfiles and came first. It also has SARIF and GitHub annotation output, which this does not. This tool adds pnpm and Yarn, and does not report platforms a package never supported: on [`test/fixtures/npm-complete`](test/fixtures/npm-complete), a complete lockfile, lockmatrix 0.1.0 reports 47 errors and this reports none.
- [lockfile-optionals](https://github.com/KanadeK/lockfile-optionals) (Python) compares an npm lockfile with a known-good earlier one.
- **On npm only and able to upgrade?** Use npm 11.3 or newer everywhere, regenerate once, and you may not need any of these.

## Gotchas

- It checks that the lockfile lists the binaries. It cannot tell whether they run, for example on an old glibc.
- A binary is recognised by its `os`/`cpu` fields or, when it is absent, by its name (`-linux-x64-gnu`) or the known-package table. A missing binary with an unusual name from an unknown package goes unnoticed.
- The table covers stable releases only, and packages released after it was generated may need an update.
- If you exclude platforms on purpose, pass `--targets` or `--ignore`; the tool does not read your pnpm or Yarn settings.
- npm lockfile v1 and pnpm lockfiles older than 6.0 are rejected with exit code 2.

## License

MIT
