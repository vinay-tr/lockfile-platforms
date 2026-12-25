import { DEFAULT_TARGETS, TARGETS, getTarget, inferPlatform, matches } from './platforms.js';
import { atLeast, isExact } from './semver.js';
import { KNOWN } from './known.js';

const LOCAL_SPEC = /^(file|link|workspace|portal):/;

/** Every platform binary `entry` should have, with whether the lockfile has it. */
function binariesOf(entry) {
  const declared = Object.entries(entry.optionalDependencies).filter(([, spec]) => !LOCAL_SPEC.test(spec));
  const names = new Map(declared);
  // Some lockfiles drop the declaration together with the binary (pnpm does when
  // binaries are excluded by config), so known packages are also checked by table.
  for (const [dep, { since }] of Object.entries(KNOWN[entry.name] ?? {})) {
    if (!names.has(dep) && atLeast(entry.version, since)) names.set(dep, null);
  }

  const binaries = [];
  for (const [name, spec] of names) {
    const found = entry.lookup(name);
    const wanted = spec !== null && isExact(spec) ? spec : null;
    const usable = found.filter((f) => wanted === null || f.version === wanted);
    const inferred = KNOWN[entry.name]?.[name] ?? inferPlatform(name);
    const meta = usable[0]?.os || usable[0]?.cpu ? usable[0] : null;
    if (!meta && !inferred) continue; // an ordinary optional dependency
    binaries.push({
      name,
      version: wanted,
      present: usable.length > 0,
      otherVersion: usable.length === 0 ? (found[0]?.version ?? null) : null,
      os: meta?.os ?? inferred?.os ?? null,
      cpu: meta?.cpu ?? inferred?.cpu ?? null,
      libc: meta?.libc ?? inferred?.libc ?? null,
    });
  }

  // "x-linux-x64" next to "x-linux-x64-musl" means the unsuffixed one is glibc.
  const linuxCpu = (b) => (b.os?.includes('linux') ? String(b.cpu) : null);
  const stem = (name) => name.replace(/[-_]?(linux|musl|glibc|gnu)/g, '');
  for (const b of binaries) {
    if (b.libc || linuxCpu(b) === null) continue;
    const hasMuslSibling = binaries.some(
      (o) => o.libc?.includes('musl') && linuxCpu(o) === linuxCpu(b) && stem(o.name) === stem(b.name),
    );
    if (hasMuslSibling) b.libc = ['glibc'];
  }
  return binaries;
}

/**
 * Check a parsed lockfile.
 * Status per package and target: "ok", "missing", or "none" (the package ships
 * no binary for that platform, so there is nothing a lockfile could be missing).
 */
export function checkLockfile(lockfile, { targets = DEFAULT_TARGETS, ignore = [] } = {}) {
  const packages = new Map();
  for (const entry of lockfile.entries) {
    if (ignore.includes(entry.name)) continue;
    const binaries = binariesOf(entry).filter((b) => !ignore.includes(b.name));
    if (binaries.length === 0) continue;

    const statusFor = (id) => {
      const wanted = binaries.filter((b) => matches(b, getTarget(id)));
      if (wanted.length === 0) return { status: 'none', missing: [] };
      const missing = wanted.filter((b) => !b.present);
      return { status: missing.length ? 'missing' : 'ok', missing };
    };
    const platforms = Object.fromEntries(targets.map((id) => [id, statusFor(id)]));
    const statuses = Object.values(platforms).map((p) => p.status);
    if (statuses.every((s) => s === 'none')) continue;

    const missing = new Map();
    for (const p of Object.values(platforms)) {
      for (const { name, version, otherVersion } of p.missing) missing.set(name, { name, version, otherVersion });
    }
    // A binary can itself pull in another one (sharp's libvips). Only list it when broken.
    if (missing.size === 0 && (entry.os || entry.cpu || inferPlatform(entry.name))) continue;

    const key = `${entry.name}@${entry.version}`;
    const previous = packages.get(key);
    if (previous && previous.missing.length >= missing.size) continue; // same package installed twice
    packages.set(key, {
      name: entry.name,
      version: entry.version,
      platforms: Object.fromEntries(Object.entries(platforms).map(([id, p]) => [id, p.status])),
      missing: [...missing.values()],
      complete: Object.keys(TARGETS).filter((id) => statusFor(id).status === 'ok'),
    });
  }

  const results = [...packages.values()].sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  const broken = results.filter((p) => p.missing.length > 0);
  return {
    kind: lockfile.kind,
    ok: broken.length === 0,
    targets,
    packages: results,
    onlyCovers: broken.length ? soleMachine(broken) : null,
  };
}

/** If every broken package works on exactly one OS/CPU, return it: probably the machine that wrote the file. */
function soleMachine(broken) {
  const shared = Object.keys(TARGETS).filter((id) => broken.every((p) => p.complete.includes(id)));
  const machines = new Set(shared.map((id) => id.replace(/-(gnu|musl)$/, '')));
  if (machines.size !== 1) return null;
  return shared.length === 1 ? shared[0] : [...machines][0];
}
