# koyomi

A modular almanac for web interfaces: date, date range and date-time pickers with
time zones, calendar (.ics) export and map links, with zero runtime dependencies.

Status: early development. The core module is being built first. The
`koyomi-picker` Web Component follows.

## Development

Requires Node 26.15 or later (built-in Temporal) and Python 3 (for the prose check).

```sh
npm install
npm run ci          # everything below, in order
npm run check:deps  # fails if any runtime dependency sneaks in
npm run format:check # Biome: 4 spaces, 100 columns (`npm run format` fixes)
npm run tokens:check # src/component/tokens.ts matches the Paper export (`npm run tokens` regenerates)
npm run lint        # Koyomi's own rules (scripts/lint.js), then Biome's limits
npm run lint:prose  # Markdown follows ASD-STE100 (vendored ste-lint.py)
npm run deadcode    # Knip: unused files, exports, types and dependencies
npm run dupes       # jscpd: copy-paste of 5+ lines and 40+ tokens
npm run typecheck   # core without the DOM, component with it, then tests
npm run test:zones  # the test suite under five device time zones
npm run build       # compiles src/ to dist/
npm run size        # gzipped size budget per part
```

Not in `ci`, because it takes about four minutes:

```sh
npm run mutate      # Stryker: plants small bugs in src/core and reports which ones no test catches
```

The report is in `reports/mutation/index.html`. `stryker.config.json` points
`tsconfigFile` at a file that does not exist on purpose. Stryker would
otherwise rewrite the tsconfig with the TypeScript API, and TypeScript 7 has
no such API.

House rules, enforced by the scripts above:

- The core (`src/core`) has no DOM and reads no clock, randomness, zone or
  locale from the device. The caller passes them in. `src/component` holds what
  needs the browser.
- Branded types (`ISODate`, `DateRange`, `TimeZone`, `Instant`, ...) can only
  be built by validating functions. Unchecked casts live in
  `src/core/brand.ts` alone.
- Export formats are pinned by committed fixtures in `test/fixtures/`. A
  change in output shows up as a diff. Update them on purpose with
  `npx vitest run -u`.

- Biome limits each function to 40 lines, cognitive complexity 10 and nesting
  depth 3, and each file to 300 lines (`biome.json`).

`npm install` points git at `.githooks/`: pre-commit checks formatting and
lint, pre-push runs `npm run ci`. There is no hosted CI yet.

Agents: see CLAUDE.md. Claude Code hooks in `.claude/` run lint and typecheck
after edits and `npm run ci` before a task is reported done. They also ask the
owner before guard files (lint rules, budgets, fixtures, configs) change.

## Commits and releases

Commit messages follow [Conventional Commits](https://www.conventionalcommits.org):
`type(scope): subject`, with type one of `feat`, `fix`, `perf`, `refactor`,
`docs`, `test`, `build`, `ci`, `style`, `chore` or `revert`. Mark a breaking
change with `!` after the type or a `BREAKING CHANGE:` footer. The
`commit-msg` hook rejects other messages.

Versions follow [Semantic Versioning](https://semver.org). `npm run release`
shows the next version and its changelog entry. It works them out from the
commits since the last `v*` tag. `feat` bumps the minor version, `fix` and
`perf` the patch, and a breaking change the major (the minor before 1.0.0).
`npm run release -- --write` updates `package.json` and `CHANGELOG.md`. Then
commit and tag as it prints. Nothing is published to npm yet.
