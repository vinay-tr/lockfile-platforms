# Notes

## Prior art (checked 2026-12-25)

Searched GitHub repositories (unauthenticated API, some queries rate-limited), npm, PyPI, Packagist and the web. No tool above 100 stars covers this. Direct competitors:

| Project | Stars | State | Overlap |
| --- | --- | --- | --- |
| [codest0411/lockmatrix](https://github.com/codest0411/lockmatrix) | 1 | On npm as 0.1.0 since 2026-11-26. Both human commits are from that day; since then only Dependabot branches. | **Same core idea** for npm v2/v3, same six default targets, also Node and zero-dep. |
| [KanadeK/lockfile-optionals](https://github.com/KanadeK/lockfile-optionals) | 0 | v0.1.0, 2026-10-24; licence change 2026-12-21 | Python. Compares an npm lockfile with a known-good baseline. |
| [maomao-1937/npm-optional-lock-diff](https://github.com/maomao-1937/npm-optional-lock-diff) | 0 | Last push 2026-11-12 | Diffs two npm lockfiles. Seen in search results only, not read. |
| [trinathone/platdep](https://github.com/trinathone/platdep) | 0 | Last push 2026-12-11 | Security audit of who declares a binary. Different question. |

Adjacent: lockfile-lint (hosts, integrity) does not look at platforms.

**Why the gate said continue.** lockmatrix clearly covers the npm half. It was judged tiny and not actively maintained (one day of human work, one star), which the brief says to record and continue. What this repo adds, verified by running both:

- pnpm and Yarn lockfiles.
- No errors for platforms a package never shipped. On `test/fixtures/npm-complete`, lockmatrix reports 47 errors, all from chokidar/fsevents and sharp's nested libvips packages.
- A repair command that keeps locked versions.

## Verified by running

- npm/cli#4828 reproduces on npm 10.8.2 (deleted lockfile, kept `node_modules`). It did not on 11.3.0, 11.19.0 or 12.2.3. The fix is npm/cli PR 8184. Some users on the issue report it again on 11.16 and 11.17; those versions were not tested.
- With the Mac-only lockfile, `npm ci` on 10.8.2 exits cleanly and `require('rollup')` then throws. npm 11.19.0 `npm ci` fails up front with `EUSAGE ... Missing:`.
- Every command in `src/fix.js` was run on a deliberately pruned lockfile and restored the original file exactly: npm 11.19.0, pnpm 10 and 12, Yarn 1.22.22, Yarn 4. Plain `pnpm install --lockfile-only` did not repair it, hence `--fix-lockfile`. On npm 10.8.2 only deleting the lockfile worked.
- 21 lockfiles from public repositories (next.js, vite, astro, n8n, react, babel, strapi and others) all pass. vite's exposed the pnpm v13 format, which an earlier draft skipped.

## Decisions

- **Judge a package by what it declares.** If a package lists no binary for a platform the status is `none`, not `missing`.
- **All matching binaries must be present**, not just one: sharp needs both its addon and libvips.
- **The known-package table is generated.** `since` is the lowest version from which every later stable release declares the binary. It exists mainly for pnpm, which drops the declaration too when binaries are excluded.
- **A binary of the wrong version counts as missing** when the declared version is exact.
- **Small purpose-built parsers** for pnpm and Yarn, to stay dependency-free. Unknown formats exit 2.
- **pnpm files with two documents:** only the last (the project's) is checked, as pnpm's docs recommend.
- **No `--fix` execution.** Regenerating a lockfile is the user's call.

## Later

- GitHub annotations, a composite action, `bun.lock`, more targets: see ISSUES.md.
- Yarn 6 (preview) lockfiles are untested.

## Decisions for Vinay

1. **Publish at all?** lockmatrix is a close neighbour. Default taken: built it, credited lockmatrix first under Alternatives. The other option is contributing pnpm/Yarn support there.
2. **npm publish.** The name `lockfile-platforms` was free on 2026-12-25. Default: not published, README uses `git clone`. After publishing, change the install section to `npx lockfile-platforms`.
3. **Default targets** are the six in the brief. linux-arm64-musl and win32-arm64 are opt-in.
