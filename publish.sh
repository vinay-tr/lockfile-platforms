#!/usr/bin/env bash
# Creates the public GitHub repo, pushes, opens the day-one issues and releases v1.0.0.
# Run once, by hand, with gh logged in as vinay-tr.
set -euo pipefail
cd "$(dirname "$0")"

REPO=vinay-tr/lockfile-platforms

[ "$(gh api user --jq .login)" = vinay-tr ] || { echo "gh is not logged in as vinay-tr" >&2; exit 1; }
[ -z "$(git status --porcelain)" ] || { echo "Uncommitted changes, stopping" >&2; exit 1; }
[ "$(git branch --show-current)" = main ] || { echo "Not on main, stopping" >&2; exit 1; }
npm test

gh repo create "$REPO" --public --source . --remote origin --push \
  --description "Check that package-lock.json, pnpm-lock.yaml or yarn.lock includes the native binaries for every platform you deploy to."

gh repo edit "$REPO" --add-topic lockfile --add-topic npm --add-topic pnpm --add-topic yarn \
  --add-topic ci --add-topic optional-dependencies

# SECURITY.md points people at private advisories, which are off by default.
gh api --method PUT "repos/$REPO/private-vulnerability-reporting" ||
  echo "Turn on private vulnerability reporting by hand: Settings > Security" >&2

issues=$(mktemp -d)
trap 'rm -rf "$issues"' EXIT
node scripts/split-issues.js "$issues"
for title in "$issues"/*.title; do
  gh issue create --repo "$REPO" --title "$(cat "$title")" --body-file "${title%.title}.body"
done

gh release create v1.0.0 --repo "$REPO" --target main --title v1.0.0 \
  --notes "First release. Checks npm, pnpm and Yarn lockfiles for missing platform binaries. See the README."
