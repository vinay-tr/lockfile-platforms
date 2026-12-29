import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fixtureDir } from './helpers.js';

const BIN = fileURLToPath(new URL('../bin/lockfile-platforms.js', import.meta.url));
const run = (...args) => {
  const { status, stdout, stderr } = spawnSync(process.execPath, [BIN, ...args], { encoding: 'utf8' });
  return { status, stdout, stderr };
};

test('exit 0 on a complete lockfile', () => {
  const { status, stdout } = run(fixtureDir('npm-complete'));
  assert.equal(status, 0);
  assert.match(stdout, /^OK: 6 native package/m);
});

test('exit 1, names the binaries and links the npm bug', () => {
  const { status, stdout } = run(fixtureDir('npm-mac-only'));
  assert.equal(status, 1);
  assert.match(stdout, /@rollup\/rollup-linux-x64-gnu@4\.40\.0/);
  assert.match(stdout, /Only darwin-arm64 is covered.*issues\/4828/);
});

test('--fix prints the command for the lockfile type', () => {
  assert.match(run(fixtureDir('npm-mac-only'), '--fix').stdout, /^  npx npm@11 install --package-lock-only$/m);
  assert.match(run(fixtureDir('pnpm-ignored'), '--fix').stdout, /^  pnpm install --lockfile-only --fix-lockfile$/m);
});

test('--json is parseable and keeps the exit code', () => {
  const { status, stdout } = run(fixtureDir('npm-mac-only'), '--json');
  assert.equal(status, 1);
  const [result] = JSON.parse(stdout);
  assert.equal(result.ok, false);
  assert.equal(result.onlyCovers, 'darwin-arm64');
  assert.deepEqual(result.fix, ['npx npm@11 install --package-lock-only']);
});

test('several paths: one bad lockfile fails the run', () => {
  assert.equal(run(fixtureDir('npm-complete'), fixtureDir('npm-mac-only')).status, 1);
});

test('--recursive checks nested lockfiles once in path order, skipping .git and node_modules', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'lockfiles-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const copy = (dir, fixture, file) => {
    mkdirSync(join(root, dir), { recursive: true });
    copyFileSync(join(fixtureDir(fixture), file), join(root, dir, file));
  };
  copy('z', 'npm-mac-only', 'package-lock.json');
  copy('apps/web', 'pnpm-complete', 'pnpm-lock.yaml');
  copy('apps/web/node_modules/lib', 'npm-complete', 'package-lock.json');
  copy('.git/cache', 'yarn-berry-complete', 'yarn.lock');
  assert.equal(run(root).status, 2);
  copy('.', 'npm-complete', 'package-lock.json');
  assert.equal(run(root).status, 0);

  const { status, stdout } = run('--recursive', join(root, 'z'), root, '--json');
  assert.equal(status, 1);
  assert.deepEqual(JSON.parse(stdout).map((r) => r.file), [
    join(root, 'apps/web/pnpm-lock.yaml'),
    join(root, 'package-lock.json'),
    join(root, 'z/package-lock.json'),
  ]);
});

test('exit 2 when it cannot check', () => {
  for (const args of [['/no/such/path'], [fixtureDir('.')], ['--targets', 'beos-x64'], ['--targets', ''], ['--nope']]) {
    const { status, stdout, stderr } = run(...args);
    assert.equal(status, 2, args.join(' '));
    assert.equal(stdout, '');
    assert.match(stderr, /^lockfile-platforms: /);
  }
});
