# koyomi

A modular almanac for web interfaces: date, date range and date-time pickers with
time zones, calendar (.ics) export and map links, with zero runtime dependencies.

Status: early development. The core module is being built first; the
`koyomi-picker` Web Component follows.

## Development

Requires Node 22.12 or later.

```sh
npm install
npm run ci          # everything below, in order
npm run check:deps  # fails if any runtime dependency sneaks in
npm run lint        # Koyomi's own rules (scripts/lint.js)
npm run typecheck   # core without the DOM, component with it, then tests
npm run test:zones  # the test suite under five device time zones
npm run build       # compiles src/ to dist/
npm run size        # gzipped size budget per part
```

House rules, enforced by the scripts above:

- The core (`src/core`) has no DOM and reads no clock, randomness, zone or
  locale from the device; those are passed in. `src/component` holds what
  needs the browser.
- Branded types (`ISODate`, `DateRange`, `TimeZone`, `Instant`, ...) can only
  be built by validating functions. Unchecked casts live in
  `src/core/brand.ts` alone.
- Export formats are pinned by committed fixtures in `test/fixtures/`; a
  change in output shows up as a diff. Update them on purpose with
  `npx vitest run -u`.

There is no hosted CI yet: `npm run ci` is run before every push.

Agents: see CLAUDE.md. Claude Code hooks in `.claude/` run lint and typecheck
after edits, `npm run ci` before a task is reported done, and ask the owner
before guard files (lint rules, budgets, fixtures, configs) change.
