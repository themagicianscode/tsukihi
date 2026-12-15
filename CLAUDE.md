# Koyomi: rules for agents

Koyomi is a dependency-free date, range and date-time picker: a headless core
(`src/core`) and a Web Component (`src/component`). README.md lists the
commands. This file lists the rules an agent must follow, and which ones the
hooks enforce.

## Goal: a self-documenting, maintainable codebase

The owner's goal is code that explains itself and stays easy to change:
small files, short functions, shallow nesting, clear names, and types that
make wrong values impossible to build. The approach comes from the
assessment "What Koyomi can take from the X posts"
(https://claude.ai/artifact/BkqLQawEJsHee1XZ1ujnxm). Its main rule is the
inverse pyramid. When a mistake turns up, stop it at the highest layer that
can stop it for good:

1. types and code,
2. an automated check (lint rule, test, budget),
3. a written rule here,
4. human review, last.

Before adding a rule to this file, ask whether a check could enforce it
instead.

## Before you report done or push

- `npm run ci` must pass. There is no hosted CI: this run is the gate.
    - The Claude Code Stop hook runs it and sends you back if it fails. It
      only skips when nothing changed since the last green run.
    - The git pre-push hook runs it too.
- After each edit to a `.ts` file in `src/` or `test/`, a hook formats the
  file, then runs lint and typecheck. Fix what it reports before moving on.
- Git pre-commit runs the format check and lint. Never bypass a git hook
  with `--no-verify`.

## Guard files: ask the person first

A hook asks the person before any edit to these. Do not try to get around it,
for example by writing through another path or tool. These files are the laws
the rest of the code is checked against, so changing them changes what
"passing" means:

- `scripts/`: lint rules, size budget, zone test runner, deps check, hook
  installer.
- `test/fixtures/`: pinned .ics and map link output.
- `biome.json`: formatting and the complexity and size limits.
- `knip.json`, `.jscpd.json`: the dead-code and duplication checks.
- `.githooks/`, `.editorconfig`.
- `tsconfig*.json`, `vitest.config.ts`, `package.json`, `package-lock.json`.
- `src/core/brand.ts`: the only file allowed to cast.
- `design/`: the token export from Paper. Re-export it from Paper (Paper MCP
  `get_tokens`, json); never edit it by hand.
- `.claude/` and this file.

If a law is wrong, say so and explain why; don't loosen it to make a check
pass.

## Code rules (enforced by `npm run ci`)

### Shape

The limits below are set in `biome.json`:

| Limit                                                  | Value          |
| ------------------------------------------------------ | -------------- |
| Indentation                                            | 4 spaces       |
| Line length                                            | 100 characters |
| Lines per file                                         | 300            |
| Lines per function in `src/` (blank lines not counted) | 40             |
| Cognitive complexity per function                      | 10             |
| Block nesting depth (nested ifs and loops)             | 3              |
| Nested callbacks                                       | 4              |
| Nested ternaries                                       | none           |

Cognitive complexity charges more for each level of nesting, so it limits
nested ifs as well as counting branches. When you hit a limit, extract a
well-named function or use an early return. Do not split code arbitrarily
just to get under it.

### Areas

- Modules live in `src/<area>/`, and tests mirror them in `test/<area>/`.
  The areas are `core` and `component` (lint rule `known-areas`).
- The component may import the core. The core never imports the component
  (`core-is-standalone`).
- The core is compiled without the DOM lib.

### Determinism and types

- The core is DOM-free and deterministic: no `Date.now`, `new Date()`,
  randomness, device zone or device locale. Pass them in.
- No `any`, no `as` casts outside `src/core/brand.ts`, no date string
  parsing with `Date`, no `innerHTML`.
- Tests run under five device time zones. A test that passes in only one is
  a bug.
- The suite can't be quietly weakened: `.only`, `.skip`, `.todo`, `skip()`
  and `process.exit` fail lint in `test/` (`no-weakened-tests`). Vitest
  fails a test with no assertion and any `.only`. `npm run test:count` fails
  if fewer tests pass than `scripts/test-count.json` says. The baseline is a
  guard file: when you add tests, ask the person before you run
  `npm run test:count -- --raise`.

### Fixtures and size

- Fixture changes are deliberate. Update them with `npx vitest run -u` (the
  guard hook asks) only when the output change is intended, and say so in
  the PR.
- The gzipped size budgets are in `scripts/size.js`.

### Design tokens

- Paper is the source of truth for the design. `design/paper-tokens.json` is
  its token export; `npm run tokens` generates `src/component/tokens.ts`
  (`--koyomi-*` on `:host`, dark values under `prefers-color-scheme`).
  `tokens:check` fails CI when the generated file is out of date.
- The generator enforces the token rules (OKLCH colours, a dark partner for
  each themed colour) and skips token types CSS properties can't use
  (breakpoints, containers, the stand-in fonts).
- In the component, colours come only from tokens: `var(--koyomi-color-*)`
  (`colours-via-tokens`).
- A design change starts in Paper, by the person. Then re-export, regenerate
  and open a PR.

### Comments

- Keep doc comments (`/** */`) on exported functions and types: they are the
  public API docs.
- Elsewhere, comment only _why_: a spec citation, a non-obvious constraint,
  a browser quirk. A comment that restates _what_ the code does means the
  name or the structure should change instead.
- No TODO, FIXME, HACK or XXX (`no-todo-comments`).

## Product rules (not yet machine-checked)

- Wall times in a zone can be skipped or repeated (DST). Every conversion
  takes a disambiguation mode; never assume a wall time exists once.
- Text inputs on touch devices are at least 16px
  (`font-size: max(16px, 1em)`) so iOS Safari doesn't zoom on focus. Never
  disable zoom in the viewport meta.
- Targets are WebKit (Safari, iOS) and Chromium. Safari has no Temporal, so
  zones go through `Intl`.
- Build the UI from reusable components (DayCell, MonthGrid,
  CalendarHeader, ...), never one-off markup.
- Picker behaviour follows `docs/picker-statechart.md`.
- UI PRs include screenshots (WebKit and Chromium, desktop and phone) as
  review artifacts.

## Git

- Commit messages are Conventional Commits (the `commit-msg` hook checks).
  Versions follow SemVer from those commits (`npm run release`).
- No runtime dependencies. Dev dependencies use exact versions.
- The person merges PRs unless they say otherwise.
