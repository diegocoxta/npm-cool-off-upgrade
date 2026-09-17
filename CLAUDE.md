# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

`cool-off-upgrade` is a tiny, **zero-dependency** Node.js CLI (`index.js`) that reports which
dependencies in a project's `package.json` have a stable upgrade available, but only counts
versions that have been public on the npm registry for at least N days (a "cool-off period",
7 by default). It never edits `package.json` or installs anything — it only prints a report and
ready-to-paste install commands.

## Commands

```bash
npm test          # node --test — runs the full suite (test/*.test.js)
npm run coverage  # node --test with coverage, enforced at 100% lines/functions/branches
```

- There is no `npm install` step — no runtime or dev dependencies exist. Tests use Node's
  built-in `node:test` module directly.
- To run a single test file: `node --test test/semver.test.js`
- To run a single test/describe block by name: `node --test --test-name-pattern="<pattern>" test/semver.test.js`
- `npm test` works on Node 18+; `npm run coverage` requires Node 22+ (used in CI's coverage job).
- CI (`.github/workflows/ci.yml`) runs `npm test` on Node 18/20/22/24 and `npm run coverage` on
  Node 22, enforcing 100% coverage.
- Run the CLI locally against any project with a `package.json`: `node index.js --days 7`, or
  `npm link` then `cool-off-upgrade --days 7`.

## Git workflow

- Commits must be micro and scoped — one logical change per commit.
- Never add `Co-Authored-By` or other AI/tool attribution trailers to commit
  messages.
- Always ask for confirmation before running `git commit` or `git push`.

## Code style

- Only comment corner cases that would otherwise be hard to understand from reading the code alone. Omit comments that just restate basic/obvious behavior or purely stylistic/static choices.
- When touching existing code, remove any pre-existing comment that doesn't meet that bar (e.g. one that just names what a simple function does) instead of leaving it in place.

## Architecture

Everything lives in the single file `index.js`, organized into clearly commented sections (in
order): CLI arguments, SemVer helpers, npm registry, package manager detection, dependency
analysis, output rendering, entry point. Each section's pure functions are exported at the bottom
of the file and tested in isolation in a matching file under `test/` (e.g. `parseArgs` ↔
`test/parseArgs.test.js`, semver helpers ↔ `test/semver.test.js`). The CLI itself only executes
when `index.js` is run as the main module (`require.main === module`), guarded by
`/* node:coverage disable */` since that branch isn't exercised by unit tests directly —
`test/cli.test.js` instead calls the exported `run()`/`printUpdateCommands()`/`readPackageJson()`
functions and mocks `console.log`/`fetch`/`fs` as needed.

The pipeline in `run()`:

1. **Read `package.json`** from `cwd` (`readPackageJson`), exiting with an error if missing/invalid.
2. **Read the cooloff config** (`getCooloffConfig`) — an optional field, keyed by the full
   package name (`COOLOFF_CONFIG_KEY`, `"diegocoxta/npm-cool-off-upgrade"`), in the analyzed
   project's `package.json` (`{ days, type, ignore }`) used as the base `overrides` for
   `parseArgs`, validated the same way as the matching CLI flags.
3. **Parse args** (`parseArgs`) — supports `--days`, `--type` (`all`/`minor`/`patch`), and
   repeatable/comma-separated `--ignore`, in both `--flag value` and `--flag=value` forms. Any
   flag actually passed wins over the cooloff config, which wins over the hardcoded defaults;
   passing `--ignore` at all replaces the config's `ignore` list rather than appending to it.
4. **Detect the package manager** (`detectPackageManager`): the `packageManager` field in
   `package.json` takes priority, then a known lock file (`detectFromLockFile`), then falls back
   to npm. `PACKAGE_MANAGERS` is the single source of truth mapping each manager to its lock
   file(s) and install-command builders.
5. **Analyze dependencies** (`analyzeDependencies`, run separately for `dependencies` and
   `devDependencies`): for each package, cleans the local version range (`cleanVersion`), fetches
   registry metadata (`getPackageData`, hits `https://registry.npmjs.org/<name>`), and picks the
   newest stable (non-prerelease) version published more than `--days` days ago
   (`getLatestStableOverDays`). Keeps it only if strictly newer than local (`isSemverGreater`) and
   classifies the jump (`getUpdateType`).
6. **Filter by `--type`** via `TYPE_FILTERS`, then **render** a single Markdown table
   (`renderTable`) and the grouped install commands (`printUpdateCommands`), merging the
   dependencies/devDependencies command groups whenever a manager's `install` and `installDev`
   builders happen to produce the identical command string. None of the four built-in managers
   trigger this today (each has a distinct `-D`/`-d` devDependency form) — the merge path exists
   for managers that don't distinguish the two, and is covered by a synthetic manager in
   `test/cli.test.js`.

SemVer here is intentionally minimal and hand-rolled (`toParts`, `isSemverGreater`,
`getUpdateType`) — there is no semver package dependency, by design.

## Contribution conventions (from CONTRIBUTING.md)

- **Stay dependency-free** — no runtime or dev dependencies, ever. Anything that would add a
  `node_modules/` will not be merged.
- Match existing style: `'use strict'`, 4-space indentation, small pure functions, comments
  only for corner cases (see "Code style" above).
- Keep user-facing strings (console output, table headers) in English.
- Update or add tests for any behavior change — `npm run coverage` must stay at 100%.
- Update `README.md` whenever behavior, options, or output change.
