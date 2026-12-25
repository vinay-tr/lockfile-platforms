import test from 'node:test';
import assert from 'node:assert/strict';
import { TARGETS, inferPlatform, matches } from '../src/platforms.js';
import { atLeast, isExact } from '../src/semver.js';
import { KNOWN } from '../src/known.js';

test('infers platforms from common naming styles', () => {
  const cases = {
    '@esbuild/linux-x64': ['linux', 'x64', null],
    '@rollup/rollup-linux-x64-musl': ['linux', 'x64', 'musl'],
    '@rollup/rollup-linux-arm-gnueabihf': ['linux', 'arm', 'glibc'],
    '@parcel/watcher-linux-arm64-glibc': ['linux', 'arm64', 'glibc'],
    '@img/sharp-linuxmusl-x64': ['linux', 'x64', 'musl'],
    '@turbo/windows-64': ['win32', 'x64', null],
    'some-tool-linux-x86_64': ['linux', 'x64', null],
    '@swc/core-win32-x64-msvc': ['win32', 'x64', null],
  };
  for (const [name, [os, cpu, libc]] of Object.entries(cases)) {
    assert.deepEqual(inferPlatform(name), { os: [os], cpu: [cpu], libc: libc && [libc] }, name);
  }
});

test('does not mistake ordinary packages for binaries', () => {
  for (const name of ['fsevents', 'windows-release', 'arm64-utils', 'linux-distro', '@img/sharp-wasm32']) {
    assert.equal(inferPlatform(name), null, name);
  }
});

test('matches follows npm os/cpu/libc rules', () => {
  const musl = TARGETS['linux-x64-musl'];
  assert.ok(matches({ os: ['linux'], cpu: ['x64'], libc: null }, musl));
  assert.ok(!matches({ os: ['linux'], cpu: ['x64'], libc: ['glibc'] }, musl));
  assert.ok(matches({ os: ['!win32'], cpu: null, libc: null }, musl));
  assert.ok(!matches({ os: ['!linux'], cpu: null, libc: null }, musl));
  assert.ok(matches({ os: ['android', 'linux'], cpu: ['x64'], libc: null }, musl));
  assert.ok(matches({ os: ['darwin'], cpu: ['arm64'], libc: ['glibc'] }, TARGETS['darwin-arm64']), 'libc is linux-only');
});

test('version helpers', () => {
  assert.ok(isExact('1.2.3') && isExact('1.2.3-beta.1'));
  assert.ok(!isExact('^1.2.3') && !isExact('npm:x@1.2.3'));
  assert.ok(atLeast('0.16.0', '0.16.0') && atLeast('1.0.0', '0.16.9') && atLeast('0.100.0', '0.16.0'));
  assert.ok(!atLeast('0.15.18', '0.16.0'));
  assert.ok(!atLeast('1.0.0-rc.1', '0.16.0') && !atLeast(null, '0.16.0'));
});

test('known table entries are well formed', () => {
  assert.ok(Object.keys(KNOWN).length > 0);
  for (const [name, binaries] of Object.entries(KNOWN)) {
    for (const [binary, info] of Object.entries(binaries)) {
      assert.ok(isExact(info.since), `${name} > ${binary}`);
      assert.ok(Array.isArray(info.os) && Array.isArray(info.cpu), `${name} > ${binary}`);
    }
  }
});
