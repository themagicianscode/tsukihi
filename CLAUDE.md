# Koyomi: rules for agents

Koyomi is a dependency-free date, range and date-time picker: a headless core
(`src/core`) and a Web Component (`src/component`). README.md lists the
commands. This file lists the rules an agent must follow, and which ones the
hooks in `.claude/` enforce.

## Before you report done or push

- `npm run ci` must pass. There is no hosted CI: this run is the gate.
  The Stop hook runs it for you and sends you back if it fails; it is skipped
  when nothing changed since the last green run.
- After each edit to a `.ts` file in `src/` or `test/`, a hook runs lint and
  typecheck. Fix what it reports before moving on.

## Guard files: ask the person first

A hook asks the person before any edit to these. Do not try to get around it
(for example by writing through another path or tool). These files are the
laws the rest of the code is checked against, so changing them changes what
"passing" means:

- `scripts/` (lint rules, size budget, the zone test runner, the deps check)
- `test/fixtures/` (pinned .ics and map link output)
- `tsconfig*.json`, `vitest.config.ts`, `package.json`, `package-lock.json`
- `src/core/brand.ts` (the only file allowed to cast)
- `.claude/` and this file

If a law is wrong, say so and explain why; don't loosen it to make a check pass.

## Code rules (enforced by `npm run ci`)

- Core is DOM-free and deterministic: no `Date.now`, `new Date()`,
  randomness, device zone or device locale. Pass them in. Browser-only code
  goes in `src/component`.
- No `any`, no `as` casts outside `src/core/brand.ts`, no date string
  parsing with `Date`, no `innerHTML`.
- Tests run under five device time zones. A test that passes in only one is
  a bug.
- Fixture changes are deliberate: update with `npx vitest run -u` only when
  the output change is intended, and say so in the PR.
- Gzipped size budgets in `scripts/size.js`.

## Product rules (not yet machine-checked)

- Wall times in a zone can be skipped or repeated (DST). Every conversion
  takes a disambiguation mode; never assume a wall time exists once.
- Text inputs on touch devices are at least 16px (`font-size: max(16px, 1em)`)
  so iOS Safari doesn't zoom on focus. Never disable zoom in the viewport meta.
- Targets are WebKit (Safari, iOS) and Chromium. Safari has no Temporal, so
  zones go through `Intl`.
- Styling: OKLCH colours only, through `--koyomi-*` design tokens; build the
  UI from reusable components (DayCell, MonthGrid, CalendarHeader, ...),
  never one-off markup. The token file lands with the component.
- Picker behaviour follows `docs/picker-statechart.md`.

## Git

- No runtime dependencies. Dev dependencies use exact versions.
- The person merges PRs unless they say otherwise.
