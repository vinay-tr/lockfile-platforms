/**
 * Lockfile parsers. Each returns:
 *   { kind, entries: [{ name, version, optionalDependencies, os, cpu, libc, lookup }] }
 * kind is "npm", "pnpm", "yarn-classic" or "yarn-berry".
 * lookup(depName) lists the entries `depName` could resolve to from that package.
 * The YAML and yarn readers understand only what those tools write, not YAML in general.
 */

export class LockfileError extends Error {}

const list = (v) => (v == null ? null : [v].flat());

export function parseLockfile(text, label = 'lockfile') {
  text = text.replace(/^﻿/, '').replace(/\r\n/g, '\n');
  if (text.includes('<<<<<<< ')) throw new LockfileError(`${label}: contains merge conflict markers`);
  // pnpm may put a document about its own version first; the project's is always last.
  const doc = text.split(/^---[ \t]*$/m).at(-1);
  if (/^\s*\{/.test(doc)) return parseJsonLockfile(doc, label);
  if (/^lockfileVersion:/m.test(doc)) return parsePnpmYaml(doc, label);
  if (/^__metadata:/m.test(text)) return parseYarnBerry(text);
  if (text.includes('# yarn lockfile v1')) return parseYarnClassic(text);
  throw new LockfileError(`${label}: not a package-lock.json, pnpm-lock.yaml or yarn.lock`);
}

// --- npm -------------------------------------------------------------------

function parseJsonLockfile(text, label) {
  let json;
  try {
    // pnpm's v13 format is JSON plus trailing commas. Strings are matched first so they stay intact.
    json = JSON.parse(text.replace(/"(?:\\.|[^"\\])*"|,(?=\s*[}\]])/g, (m) => (m === ',' ? '' : m)));
  } catch (err) {
    throw new LockfileError(`${label}: invalid JSON (${err.message})`);
  }
  return typeof json.lockfileVersion === 'string' ? fromPnpmJson(json, label) : fromNpm(json, label);
}

function fromNpm(json, label) {
  if (![2, 3].includes(json.lockfileVersion) || !json.packages || typeof json.packages !== 'object') {
    throw new LockfileError(
      `${label}: unsupported lockfileVersion ${json.lockfileVersion}; need npm lockfile v2 or v3 (npm 7 or newer)`,
    );
  }
  const byPath = new Map();
  for (const [path, pkg] of Object.entries(json.packages)) {
    if (pkg.link) continue; // the link's target has its own entry
    byPath.set(path, {
      name: pkg.name ?? (path === '' ? '<root>' : path.split('node_modules/').at(-1)),
      version: pkg.version ?? null,
      optionalDependencies: pkg.optionalDependencies ?? {},
      os: list(pkg.os),
      cpu: list(pkg.cpu),
      libc: list(pkg.libc),
      // Same walk Node does: own node_modules first, then each parent directory.
      lookup(dep) {
        for (let dir = path; ; dir = dir.includes('/') ? dir.slice(0, dir.lastIndexOf('/')) : '') {
          const hit = byPath.get(`${dir ? `${dir}/` : ''}node_modules/${dep}`);
          if (hit) return [hit];
          if (dir === '') return [];
        }
      },
    });
  }
  return { kind: 'npm', entries: [...byPath.values()] };
}

/** pnpm and yarn keep one flat list, so a dependency is found by name. */
function flat(kind, entries) {
  const byName = new Map();
  for (const e of entries) {
    if (!byName.has(e.name)) byName.set(e.name, []);
    byName.get(e.name).push(e);
  }
  for (const e of entries) e.lookup = (dep) => byName.get(dep) ?? [];
  return { kind, entries };
}

// --- pnpm ------------------------------------------------------------------

const unquote = (s) => s.trim().replace(/^(['"])(.*)\1$/, '$2');

/** "a@1.0.0(peer@2)" or "/a@1.0.0" -> name and version. */
function splitPnpmKey(key) {
  const id = key.replace(/^\//, '').replace(/\(.*$/, '');
  const at = id.indexOf('@', 1);
  return at === -1 ? null : { name: id.slice(0, at), version: id.slice(at + 1) };
}

function unsupportedPnpm(label, version) {
  return new LockfileError(`${label}: unsupported pnpm lockfileVersion ${version}; need 6, 9 or 13 (pnpm 8 or newer)`);
}

/** The opt-in `lockfile.format: v13` of pnpm 12. */
function fromPnpmJson(json, label) {
  if (!json.lockfileVersion.startsWith('13.') || !json.packages) throw unsupportedPnpm(label, json.lockfileVersion);
  const entries = [];
  for (const [key, pkg] of Object.entries(json.packages)) {
    const id = splitPnpmKey(key);
    if (!id) continue;
    const optional = Object.entries(pkg.optionalDependencies ?? {});
    entries.push({
      ...id,
      optionalDependencies: Object.fromEntries(
        optional.map(([name, ref]) => [name, typeof ref === 'string' ? ref : (ref.version ?? '')]),
      ),
      os: list(pkg.os),
      cpu: list(pkg.cpu),
      libc: list(pkg.libc),
    });
  }
  return flat('pnpm', entries);
}

function parsePnpmYaml(text, label) {
  const version = /^lockfileVersion:\s*['"]?([\d.]+)/m.exec(text)?.[1] ?? 'unknown';
  if (!/^[69]\./.test(version)) throw unsupportedPnpm(label, version);
  const entries = new Map();
  // v9 splits a package over `packages` and `snapshots`; without the former it cannot be installed.
  const installable = new Set();
  let section = '';
  let entry = null;
  let field = '';
  // Very long keys are written as "? key" followed by ": value".
  const lines = text.replace(/^  \? (.+)\n  : /gm, '  $1:\n    ').split('\n');
  for (const line of lines) {
    if (line.trim() === '' || line.startsWith('#')) continue;
    const indent = line.length - line.trimStart().length;
    if (indent === 0) {
      section = line.replace(/:.*$/, '');
      entry = null;
      continue;
    }
    if (section !== 'packages' && section !== 'snapshots') continue;
    if (indent === 2) {
      const id = splitPnpmKey(unquote(line.trim().replace(/:(\s*\{\})?$/, '')));
      entry = null;
      field = '';
      if (!id) continue;
      const key = `${id.name}@${id.version}`;
      entry = entries.get(key) ?? { ...id, optionalDependencies: {}, os: null, cpu: null, libc: null };
      entries.set(key, entry);
      if (section === 'packages') installable.add(entry);
    } else if (entry && indent === 4) {
      const [, name, value] = /^\s*(\w+):\s*(.*)$/.exec(line) ?? [];
      field = name ?? '';
      if (['os', 'cpu', 'libc'].includes(field) && value) {
        entry[field] = value.replace(/^\[|\]$/g, '').split(',').map(unquote);
      }
    } else if (entry && indent === 6) {
      if (field === 'optionalDependencies') {
        const [, name, value] = /^\s*('[^']+'|"[^"]+"|[^'":]+):\s*(.*)$/.exec(line) ?? [];
        if (name) entry.optionalDependencies[unquote(name)] = unquote(value).replace(/\(.*$/, '');
      } else if (['os', 'cpu', 'libc'].includes(field) && line.trim().startsWith('- ')) {
        (entry[field] ??= []).push(unquote(line.trim().slice(2)));
      }
    }
  }
  return flat('pnpm', [...installable]);
}

// --- yarn ------------------------------------------------------------------

/** Both yarn formats are blocks: an unindented key line, then indented fields. */
function yarnBlocks(text) {
  const blocks = [];
  let block;
  let field = '';
  for (const line of text.replace(/^\? (.+)\n: */gm, '$1:\n  ').split('\n')) {
    if (line.trim() === '' || line.startsWith('#')) continue;
    if (!line.startsWith(' ')) {
// `"a@^1, a@^2":` or `a@^1, a@^2:`; the first descriptor is enough to get the name.
      const key = line.replace(/:\s*$/, '').replaceAll('"', '').split(', ')[0];
      block = { key, fields: {}, maps: {} };
      blocks.push(block);
      continue;
    }
    if (!block) continue;
    // Berry writes `name: value`, classic writes `name value`.
    const [, name, value] = /^\s*("[^"]+"|[^\s:]+):?\s*(.*)$/.exec(line) ?? [];
    if (!name) continue;
    const indent = line.length - line.trimStart().length;
    if (indent === 2) {
      field = unquote(name);
      if (value) block.fields[field] = unquote(value);
      else block.maps[field] = {};
    } else if (indent === 4 && block.maps[field]) {
      block.maps[field][unquote(name)] = unquote(value);
    } else if (indent === 6 && field === 'dependenciesMeta' && name === 'optional' && value === 'true') {
      (block.optional ??= new Set()).add(Object.keys(block.maps[field]).at(-1));
    }
  }
  return blocks;
}

const descriptorName = (d) => d.slice(0, d.indexOf('@', 1));

function parseYarnClassic(text) {
  const entries = yarnBlocks(text).map((b) => ({
    name: descriptorName(b.key),
    version: b.fields.version ?? null,
    optionalDependencies: b.maps.optionalDependencies ?? {},
    os: null,
    cpu: null,
    libc: null,
  }));
  return flat('yarn-classic', entries);
}

function parseYarnBerry(text) {
  const entries = [];
  for (const b of yarnBlocks(text)) {
    if (b.key === '__metadata') continue;
    const conditions = { os: null, cpu: null, libc: null };
    // e.g. "os=linux & cpu=x64 & libc=glibc" or "(os=android | os=linux) & cpu=x64"
    for (const [, k, v] of (b.fields.conditions ?? '').matchAll(/(os|cpu|libc)=([^\s&|()]+)/g)) {
      (conditions[k] ??= []).push(v);
    }
    const deps = b.maps.dependencies ?? {};
    const optional = Object.entries(deps).filter(([name]) => b.optional?.has(name));
    entries.push({
      name: descriptorName(b.fields.resolution ?? b.key),
      version: b.fields.version ?? null,
      optionalDependencies: Object.fromEntries(optional.map(([n, spec]) => [n, spec.replace(/^npm:/, '')])),
      ...conditions,
    });
  }
  return flat('yarn-berry', entries);
}
