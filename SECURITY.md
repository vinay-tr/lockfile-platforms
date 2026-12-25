# Security

Please report vulnerabilities privately through
[GitHub security advisories](https://github.com/vinay-tr/lockfile-platforms/security/advisories/new), not in a public issue.

The CLI reads the lockfiles you point it at and prints text. It does not use the network, run other programs or write files. A lockfile that makes it do any of those, or hang, is a security bug.

`scripts/update-known.js` is a maintainer script that reads the npm registry. It is not part of the CLI.

Only the latest release gets fixes.
