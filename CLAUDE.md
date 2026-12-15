# Koyomi: rules for agents

Koyomi is a dependency-free date, range and date-time picker: a headless
core (`src/core`) and a Web Component (`src/component`). README.md lists
the commands.

## Goal: a self-documenting, maintainable codebase

Small files, short functions, clear names, and types that make wrong values
impossible to build. When a mistake turns up, stop it at the highest layer
that can stop it for good:

1. types and code,
2. an automated check (lint rule, test, hook, budget),
3. a written rule here or in `.claude/rules/`,
4. human review, last.

Before you add prose, ask whether a check could enforce it instead.
Comments say why (a spec, a constraint, a browser quirk), never what: a
comment that restates the code means the name or the structure should
change.

## The gate

- `npm run ci` must pass before you report done or push. There is no
  hosted CI. The Stop hook and the git pre-push hook run it.
- Run `/finish` before you report a change done. Run `/add-check` when a
  mistake comes back.
- Every check names its fix. Read the message, fix the cause, run again.

## Guard files

`.claude/hooks/guard-list.mjs` lists the files that define what "passing"
means: checks, budgets, fixtures, configs, hooks, this file. A hook asks the
person before any change to them. Do not route around it. If a law is wrong,
say why and ask; never loosen it to make a check pass.

## Where the rest lives

- Mechanical rules: `biome.json`, `scripts/lint-rules.js`, the tests, the
  hooks. Read them; don't restate them.
- Judgment rules: `.claude/rules/` (core, component, tests). They load when
  you open matching files.
- Why a decision was made: `docs/decisions/`.
- Picker behaviour: `docs/picker-statechart.md`.

## Git

- Conventional Commits (the `commit-msg` hook checks). SemVer from those
  commits (`npm run release`).
- The person merges PRs unless they say otherwise.
