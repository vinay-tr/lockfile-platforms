import test from 'node:test';
import assert from 'node:assert/strict';
import { LockfileError, parseLockfile } from '../src/index.js';
import { check, readFixture } from './helpers.js';

const rejects = (text, pattern) =>
  assert.throws(() => parseLockfile(text, 'f'), (e) => e instanceof LockfileError && pattern.test(e.message));

test('rejects what it cannot read instead of passing it', () => {
  rejects('{"lockfileVersion": 1, "dependencies": {}}', /need npm lockfile v2 or v3/);
  rejects('{ nope', /invalid JSON/);
  rejects("lockfileVersion: '5.4'\n", /unsupported pnpm lockfileVersion 5\.4/);
  rejects('{"lockfileVersion": "14.0", "packages": {}}', /unsupported pnpm lockfileVersion 14\.0/);
  rejects('hello', /not a package-lock/);
  rejects('', /not a package-lock/);
  rejects('<<<<<<< HEAD\n{}', /merge conflict/);
});

test('CRLF and BOM do not change the result', () => {
  for (const name of ['npm-mac-only', 'pnpm-ignored', 'yarn-berry-complete', 'yarn-classic-complete']) {
    const text = readFixture(name);
    assert.deepEqual(check(`\uFEFF${text.replaceAll('\n', '\r\n')}`), check(text), name);
  }
});

test('pnpm: the project document is the last one', () => {
  const boot = "---\nlockfileVersion: '9.0'\n\nimporters:\n\n  .:\n    packageManagerDependencies:\n      pnpm:\n        specifier: 12.0.0\n        version: 12.0.0\n\n---\n";
  for (const name of ['pnpm-darwin-only', 'pnpm13-darwin-only']) {
    const text = readFixture(name);
    assert.deepEqual(check(boot + text), check(text), name);
  }
});

test('pnpm: peer suffixes and "? key" long keys are understood', () => {
  const { entries } = parseLockfile(
    "lockfileVersion: '9.0'\n\npackages:\n\n  ? '@a/tool-linux-x64@1.0.0'\n  : resolution: {integrity: x}\n    cpu: [x64]\n    os: [linux]\n\n  '@a/tool@1.0.0':\n    resolution: {integrity: x}\n\nsnapshots:\n\n  '@a/tool@1.0.0(peer@2.0.0(deep@1.0.0))':\n    optionalDependencies:\n      '@a/tool-linux-x64': 1.0.0(peer@2.0.0)\n",
  );
  assert.deepEqual(entries.map((e) => [e.name, e.version, e.os, e.optionalDependencies]), [
    ['@a/tool-linux-x64', '1.0.0', ['linux'], {}],
    ['@a/tool', '1.0.0', null, { '@a/tool-linux-x64': '1.0.0' }],
  ]);
});

test('yarn: scoped, unscoped and multi-range keys give the right names', () => {
  const { entries } = parseLockfile(
    '# yarn lockfile v1\n\n"@a/b@^1.0.0", "@a/b@^1.2.0":\n  version "1.2.0"\n\nc@^1, c@^2:\n  version "2.0.0"\n',
  );
  assert.deepEqual(entries.map((e) => [e.name, e.version]), [['@a/b', '1.2.0'], ['c', '2.0.0']]);
});
