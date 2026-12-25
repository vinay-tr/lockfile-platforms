import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_TARGETS } from '../src/index.js';
import { check, missingNames, npmLock, readFixture, row } from './helpers.js';

const only = (...ok) => Object.fromEntries(DEFAULT_TARGETS.map((t) => [t, ok.includes(t) ? 'ok' : 'missing']));
const linux = (cpu, libc) => ({ version: '1.0.0', os: ['linux'], cpu: [cpu], ...(libc && { libc: [libc] }) });

for (const name of ['npm', 'pnpm', 'pnpm8', 'pnpm13', 'yarn-classic', 'yarn-berry']) {
  test(`${name}: complete lockfile passes and native packages are really seen`, () => {
    const result = check(readFixture(`${name}-complete`));
    assert.equal(result.ok, true);
    assert.deepEqual(missingNames(result), []);
    for (const pkg of ['esbuild', 'rollup', 'sharp']) assert.deepEqual(row(result, pkg).platforms, only(...DEFAULT_TARGETS), pkg);
  });
}

for (const name of ['npm-mac-only', 'pnpm-darwin-only', 'pnpm13-darwin-only']) {
  test(`${name}: every other platform is reported missing`, () => {
    const result = check(readFixture(name));
    assert.equal(result.ok, false);
    for (const pkg of ['esbuild', 'rollup', 'sharp']) assert.deepEqual(row(result, pkg).platforms, only('darwin-arm64'), pkg);
    assert.equal(missingNames(result).length, 18);
    assert.equal(result.onlyCovers, 'darwin-arm64');
  });
}

test('pnpm: binaries excluded by config are found through the known-package table', () => {
  const result = check(readFixture('pnpm-ignored'));
  assert.deepEqual(missingNames(result), ['@esbuild/linux-arm64', '@esbuild/linux-x64']);
  assert.equal(result.onlyCovers, null);
});

for (const name of ['yarn-classic', 'yarn-berry', 'pnpm']) {
  test(`${name}: a binary cut out of a complete lockfile is reported`, () => {
    const text = readFixture(`${name}-complete`);
    const cut = text.replace(/^ *["']@rollup\/rollup-linux-x64-gnu@[^\n]*:\n(?: +[^\n]+\n)+/m, '');
    assert.notEqual(cut, text);
    const result = check(cut);
    assert.deepEqual(missingNames(result), ['@rollup/rollup-linux-x64-gnu']);
    assert.equal(row(result, 'rollup').platforms['linux-x64-gnu'], 'missing');
    assert.equal(row(result, 'rollup').platforms['linux-x64-musl'], 'ok');
  });
}

test('a platform the package never shipped for is not an error', () => {
  const result = check(readFixture('npm-complete'));
  assert.equal(row(result, 'chokidar').platforms['linux-x64-gnu'], 'none');
  assert.equal(row(result, 'chokidar').platforms['darwin-arm64'], 'ok');
});

test('targets and ignore narrow the check', () => {
  const text = readFixture('npm-mac-only');
  assert.equal(check(text, { targets: ['darwin-arm64'] }).ok, true);
  assert.equal(check(text, { ignore: ['esbuild', 'rollup', 'sharp'] }).ok, true);
  assert.ok(!missingNames(check(text, { ignore: ['@esbuild/linux-x64'] })).includes('@esbuild/linux-x64'));
});

test('packages outside the known table are checked from what they declare', () => {
  const result = check(npmLock({
    'node_modules/tool': { version: '1.0.0', optionalDependencies: { 'tool-linux-x64-gnu': '1.0.0', 'tool-darwin-arm64': '1.0.0' } },
    'node_modules/tool-darwin-arm64': { version: '1.0.0', os: ['darwin'], cpu: ['arm64'] },
  }));
  assert.deepEqual(missingNames(result), ['tool-linux-x64-gnu']);
});

test('an unsuffixed linux binary next to a musl one means glibc', () => {
  const result = check(npmLock({
    'node_modules/tool': { version: '1.0.0', optionalDependencies: { 'tool-linux-x64': '1.0.0', 'tool-linux-x64-musl': '1.0.0' } },
    'node_modules/tool-linux-x64-musl': linux('x64', 'musl'),
  }));
  assert.equal(row(result, 'tool').platforms['linux-x64-gnu'], 'missing');
  assert.equal(row(result, 'tool').platforms['linux-x64-musl'], 'ok');
});

test('npm: a hoisted binary of another version does not count', () => {
  const tool = (version) => ({ version, optionalDependencies: { 'tool-linux-x64': version } });
  const result = check(npmLock({
    'node_modules/tool': tool('1.0.0'),
    'node_modules/tool-linux-x64': linux('x64'),
    'node_modules/app/node_modules/tool': tool('2.0.0'),
  }));
  assert.deepEqual(result.packages.map((p) => [p.version, p.missing]), [
    ['1.0.0', []],
    ['2.0.0', [{ name: 'tool-linux-x64', version: '2.0.0', otherVersion: '1.0.0' }]],
  ]);
});

test('npm: workspace packages resolve binaries from the root', () => {
  const result = check(npmLock({
    'packages/a': { name: '@me/a', version: '1.0.0' },
    'node_modules/@me/a': { resolved: 'packages/a', link: true },
    'packages/a/node_modules/tool': { version: '1.0.0', optionalDependencies: { 'tool-linux-x64': '1.0.0' } },
    'node_modules/tool-linux-x64': linux('x64'),
  }));
  assert.equal(result.ok, true);
  assert.equal(result.packages.length, 1);
});

test('ordinary optional dependencies are left alone', () => {
  const result = check(npmLock({ 'node_modules/ws': { version: '1.0.0', optionalDependencies: { bufferutil: '^4.0.0' } } }));
  assert.deepEqual(result.packages, []);
});
