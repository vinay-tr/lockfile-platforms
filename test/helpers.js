import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { parseLockfile, checkLockfile } from '../src/index.js';

export const fixtureDir = (name) => fileURLToPath(new URL(`./fixtures/${name}`, import.meta.url));

export function readFixture(name) {
  const file = readdirSync(fixtureDir(name)).find((f) => /^(package-lock\.json|pnpm-lock\.yaml|yarn\.lock)$/.test(f));
  return readFileSync(join(fixtureDir(name), file), 'utf8');
}
export const check = (text, options) => checkLockfile(parseLockfile(text), options);
export const row = (result, name) => result.packages.find((p) => p.name === name);
export const missingNames = (result) => result.packages.flatMap((p) => p.missing.map((m) => m.name)).sort();

/** A minimal npm v3 lockfile from a map of path -> entry. */
export const npmLock = (packages) =>
  JSON.stringify({ lockfileVersion: 3, packages: { '': { name: 'app' }, ...packages } });
