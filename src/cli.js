import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { parseLockfile, LockfileError } from './lockfiles.js';
import { checkLockfile } from './check.js';
import { FIXES } from './fix.js';
import { DEFAULT_TARGETS, EXTRA_TARGETS, getTarget } from './platforms.js';

const FILES = ['package-lock.json', 'npm-shrinkwrap.json', 'pnpm-lock.yaml', 'yarn.lock'];

const HELP = `Usage: lockfile-platforms [path ...] [options]

Checks that a lockfile includes the native binaries for every platform you target.
A path is a lockfile or a directory containing one. Default: current directory.

Options:
  --targets <list>   comma-separated platforms to check
                     default: ${DEFAULT_TARGETS.slice(0, 3).join(',')},
                              ${DEFAULT_TARGETS.slice(3).join(',')}
                     also available: ${Object.keys(EXTRA_TARGETS).join(', ')}
  --ignore <list>    comma-separated package or binary names to skip
  --recursive        search subdirectories, skipping node_modules and .git
  --fix              print the command that regenerates the lockfile (does not run it)
  --json             machine-readable output
  -h, --help         show this help
  -v, --version      show version

Exit codes: 0 complete, 1 binaries missing, 2 could not check.
`;

const split = (s) => (s ?? '').split(',').map((v) => v.trim()).filter(Boolean);

function walk(root) {
  const found = [];
  const dirs = [root];
  while (dirs.length) {
    const dir = dirs.pop();
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (entry.name === '.git' || entry.name === 'node_modules') continue;
      if (entry.isDirectory()) dirs.push(join(dir, entry.name));
      else if (entry.isFile() && FILES.includes(entry.name)) found.push(join(dir, entry.name));
    }
  }
  return found;
}

function findLockfiles(path, recursive) {
  if (!existsSync(path)) throw new LockfileError(`${path}: no such file or directory`);
  if (!statSync(path).isDirectory()) return [path];
  const found = recursive ? walk(path) : FILES.map((f) => join(path, f)).filter((f) => existsSync(f));
  if (found.length === 0) throw new LockfileError(`${path}: no lockfile found (looked for ${FILES.join(', ')})`);
  return found;
}

function table(result) {
  const rows = [
    ['', ...result.targets],
    ...result.packages.map((p) => [
      `${p.name}@${p.version}`,
      ...result.targets.map((t) => ({ ok: 'ok', missing: 'MISSING', none: '-' })[p.platforms[t]]),
    ]),
  ];
  const widths = rows[0].map((_, i) => Math.max(...rows.map((r) => r[i].length)));
  return rows.map((r) => `  ${r.map((c, i) => c.padEnd(widths[i])).join('  ')}`.trimEnd()).join('\n');
}

function report(file, result, fix) {
  const out = [file, ''];
  if (result.packages.length === 0) {
    out.push('  No packages with native binaries for these platforms.', '');
    return out.join('\n');
  }
  out.push(table(result), '');
  if (result.ok) {
    out.push(`OK: ${result.packages.length} native package(s) cover every checked platform they ship for.`, '');
    return out.join('\n');
  }
  const missing = result.packages.flatMap((p) => p.missing);
  out.push(`${missing.length} native binaries missing from the lockfile:`);
  for (const m of missing) {
    const other = m.otherVersion ? ` (lockfile only has ${m.otherVersion})` : '';
    out.push(`  ${m.name}${m.version ? `@${m.version}` : ''}${other}`);
  }
  out.push('');
  if (result.onlyCovers) {
    out.push(
      result.kind === 'npm'
        ? `Only ${result.onlyCovers} is covered, the usual sign of https://github.com/npm/cli/issues/4828`
        : `Only ${result.onlyCovers} is covered.`,
      '',
    );
  }
  if (fix) {
    const { commands, note } = FIXES[result.kind];
    out.push('To regenerate, run:', ...commands.map((c) => `  ${c}`), '', note, '');
  } else {
    out.push('Run again with --fix to print the command that regenerates it.', '');
  }
  return out.join('\n');
}

export function main(argv, { stdout = process.stdout, stderr = process.stderr } = {}) {
  try {
    const { values, positionals } = parseArgs({
      args: argv,
      allowPositionals: true,
      options: {
        targets: { type: 'string' },
        ignore: { type: 'string' },
        recursive: { type: 'boolean' },
        fix: { type: 'boolean' },
        json: { type: 'boolean' },
        help: { type: 'boolean', short: 'h' },
        version: { type: 'boolean', short: 'v' },
      },
    });
    if (values.help) {
      stdout.write(HELP);
      return 0;
    }
    if (values.version) {
      const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
      stdout.write(`${pkg.version}\n`);
      return 0;
    }
    const targets = values.targets === undefined ? DEFAULT_TARGETS : [...new Set(split(values.targets))];
    if (targets.length === 0) throw new LockfileError('--targets is empty');
    const unknown = targets.filter((t) => !getTarget(t));
    if (unknown.length) {
      const all = [...DEFAULT_TARGETS, ...Object.keys(EXTRA_TARGETS)].join(', ');
      throw new LockfileError(`unknown target ${unknown.join(', ')}; choose from ${all}`);
    }

    const paths = positionals.length ? positionals : ['.'];
    const found = paths.flatMap((path) => findLockfiles(path, values.recursive));
    const files = values.recursive ? [...new Map(found.map((file) => [resolve(file), file])).values()].sort() : found;
    const results = files.map((file) => {
      const lockfile = parseLockfile(readFileSync(file, 'utf8'), file);
      return { file, ...checkLockfile(lockfile, { targets, ignore: split(values.ignore) }) };
    });
    if (values.json) {
      const withFix = results.map((r) => ({ ...r, fix: r.ok ? null : FIXES[r.kind].commands }));
      stdout.write(`${JSON.stringify(withFix, null, 2)}\n`);
    } else {
      stdout.write(results.map((r) => report(r.file, r, values.fix)).join('\n'));
    }
    return results.every((r) => r.ok) ? 0 : 1;
  } catch (err) {
    if (!(err instanceof LockfileError) && !err.code) throw err;
    stderr.write(`lockfile-platforms: ${err.message}\n`);
    return 2;
  }
}
