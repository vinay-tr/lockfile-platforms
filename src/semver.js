/** The two version questions this tool asks. Deliberately not a semver library. */

const EXACT = /^(\d+)\.(\d+)\.(\d+)(-[0-9A-Za-z.-]+)?(\+[0-9A-Za-z.-]+)?$/;

export const isExact = (spec) => EXACT.test(spec);

/** Is stable `version` >= `floor`? Prereleases answer false: the table only covers stable releases. */
export function atLeast(version, floor) {
  const v = EXACT.exec(version ?? '');
  if (!v || v[4]) return false;
  const f = EXACT.exec(floor);
  for (let i = 1; i <= 3; i++) {
    const diff = Number(v[i]) - Number(f[i]);
    if (diff !== 0) return diff > 0;
  }
  return true;
}
