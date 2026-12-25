/** Platform targets, npm os/cpu/libc matching, and platform inference from package names. */

export const TARGETS = {
  'linux-x64-gnu': { os: 'linux', cpu: 'x64', libc: 'glibc' },
  'linux-x64-musl': { os: 'linux', cpu: 'x64', libc: 'musl' },
  'linux-arm64-gnu': { os: 'linux', cpu: 'arm64', libc: 'glibc' },
  'darwin-arm64': { os: 'darwin', cpu: 'arm64' },
  'darwin-x64': { os: 'darwin', cpu: 'x64' },
  'win32-x64': { os: 'win32', cpu: 'x64' },
};
export const DEFAULT_TARGETS = Object.keys(TARGETS);

/** Extra targets accepted by --targets but not checked by default. */
export const EXTRA_TARGETS = {
  'linux-arm64-musl': { os: 'linux', cpu: 'arm64', libc: 'musl' },
  'win32-arm64': { os: 'win32', cpu: 'arm64' },
};

export function getTarget(id) {
  if (Object.hasOwn(TARGETS, id)) return TARGETS[id];
  if (Object.hasOwn(EXTRA_TARGETS, id)) return EXTRA_TARGETS[id];
  return null;
}

/** npm semantics: a "!x" entry blocks x; if any plain entries exist, one must match. */
function allows(list, value) {
  if (!list || list.length === 0) return true;
  if (list.includes(`!${value}`)) return false;
  const allowed = list.filter((v) => !v.startsWith('!'));
  return allowed.length === 0 || allowed.includes(value) || allowed.includes('any');
}

/** Does a binary with these constraints run on this target? libc only applies on linux. */
export function matches(platform, target) {
  return (
    allows(platform.os, target.os) &&
    allows(platform.cpu, target.cpu) &&
    (target.os !== 'linux' || allows(platform.libc, target.libc))
  );
}

const OS = {
  linux: 'linux', linuxmusl: 'linux', linuxglibc: 'linux',
  darwin: 'darwin', macos: 'darwin', osx: 'darwin',
  win32: 'win32', windows: 'win32',
  android: 'android', freebsd: 'freebsd', netbsd: 'netbsd', openbsd: 'openbsd',
  openharmony: 'openharmony', sunos: 'sunos', aix: 'aix',
};
const CPU = {
  x64: 'x64', amd64: 'x64', 64: 'x64',
  arm64: 'arm64', aarch64: 'arm64',
  arm: 'arm', armv6: 'arm', armv7: 'arm', armhf: 'arm',
  ia32: 'ia32', x86: 'ia32', 386: 'ia32', 32: 'ia32',
  ppc64: 'ppc64', ppc64le: 'ppc64', s390x: 's390x', riscv64: 'riscv64',
  loong64: 'loong64', loongarch64: 'loong64', mips64el: 'mips64el',
  universal: 'any',
};
const LIBC = {
  gnu: 'glibc', glibc: 'glibc', gnueabihf: 'glibc', linuxglibc: 'glibc',
  musl: 'musl', musleabihf: 'musl', linuxmusl: 'musl',
};

/**
 * "@rollup/rollup-linux-x64-musl" -> { os: ['linux'], cpu: ['x64'], libc: ['musl'] }.
 * Returns null unless the name carries both an OS and a CPU: guessing on less
 * would turn ordinary packages such as "windows-release" into binaries.
 */
export function inferPlatform(name) {
  const tokens = name.toLowerCase().replace(/x86_64/g, 'x64').split(/[-_./@]+/);
  const last = (map) => {
    const hit = tokens.findLast((t) => Object.hasOwn(map, t));
    return hit === undefined ? null : [map[hit]];
  };
  const os = last(OS);
  const cpu = last(CPU);
  if (!os || !cpu) return null;
  return { os, cpu, libc: os[0] === 'linux' ? last(LIBC) : null };
}
