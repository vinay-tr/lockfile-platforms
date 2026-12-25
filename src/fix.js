/** Regeneration advice per package manager. Printed, never executed. */
export const FIXES = {
  npm: {
    commands: ['npx npm@11 install --package-lock-only'],
    note:
      'Adds the missing entries and keeps your locked versions. npm older than 11.3 will not repair\n' +
      'the file this way; there you must delete node_modules and package-lock.json and reinstall.',
  },
  pnpm: {
    commands: ['pnpm install --lockfile-only --fix-lockfile'],
    note:
      'pnpm records every platform by default. If entries are still missing afterwards, look for\n' +
      'ignoredOptionalDependencies or supportedArchitectures.resolve in your pnpm settings.',
  },
  'yarn-classic': { commands: ['yarn install'], note: 'Yarn records every platform by default.' },
  'yarn-berry': {
    commands: ['yarn install --mode=update-lockfile'],
    note: 'Yarn records every platform by default.',
  },
};
