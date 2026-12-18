<p align="center"><img src="docs/logo.svg" width="160" height="160" alt="Tsukihi logo: a sun sets, a moon rises, and the selected day moves on"></p>
<p align="center">
<a href="https://www.npmjs.com/package/tsukihi"><img src="https://img.shields.io/npm/v/tsukihi" alt="npm version"></a>
<a href="https://github.com/themagicianscode/tsukihi/actions/workflows/ci.yml?query=branch%3Amain"><img src="https://github.com/themagicianscode/tsukihi/actions/workflows/ci.yml/badge.svg?branch=main" alt="ci status on main"></a>
<a href="LICENSE"><img src="https://img.shields.io/npm/l/tsukihi" alt="MIT license"></a>
</p>

# tsukihi 月日

Tsukihi (月日) means "moons and suns": the passing of days.

A modular almanac for web interfaces: date, date range and date-time pickers with
time zones, calendar (.ics) export and map links, with zero runtime dependencies.

Status: v1. Browsers: Safari and iOS 27.3 or later, and current Chromium.
Both ship built-in Temporal, which the core uses for time zones.

## Install

Version 0.0.1 holds the headless core only. The picker element comes in a later release.

```sh
npm install tsukihi
```

```js
import { mapLinks, toICS } from "tsukihi/core";
```

## Use

```html
<script type="module" src="dist/component/index.js"></script>

<form>
    <tsukihi-picker name="day" label="Delivery day" min="2026-12-15"></tsukihi-picker>
    <tsukihi-picker name="stay" mode="range" label="Arrival" end-label="Departure"></tsukihi-picker>
    <tsukihi-picker name="starts" mode="datetime" label="Starts" time-zone="Europe/Warsaw"></tsukihi-picker>
</form>
```

The element takes part in forms like an input. It submits one text value:

| `mode`             | Value                                               |
| ------------------ | --------------------------------------------------- |
| `single` (default) | `2026-12-24`                                        |
| `range`            | `2026-12-24/2026-12-28` (ISO 8601 interval)         |
| `datetime`         | `2026-12-24T18:00[Europe/Warsaw]` (Temporal format) |

Attributes: `mode`, `value` (the first value, also after a form reset),
`min`, `max`, `label`, `end-label` (range), `time-zone` (date-time, default:
the device's zone), `locale` (default: the nearest `lang`) and `name`. In
date-time mode, `zone-selector` adds a globe button that opens a list of time
zones with a search field. Set `disabledDates` in JavaScript to a `Set` of ISO dates or a function. The
element fires `change` when its value changes.

People can type a date in their own format, such as `24/12/2026` in en-GB or
`2026/12/24` in Japanese. A value that doesn't parse stays in the field with a
message under it, and the value doesn't change. On screens 480px wide or less,
the calendar opens as a bottom sheet with a Done button. A range picker on
the sheet shows the picked range and its number of nights above the calendar.

All colours, sizes and radii are `--tsukihi-*` custom properties on the
element (`src/component/tokens.ts`, generated from the Paper design). A page
can override any of them. The dark theme follows `prefers-color-scheme`.

The headless core (`dist/core/index.js`) has the same logic without the DOM:
the picker reducer `nextPicker`, typed-input parsers, `.ics` export
(`toICS`) and Apple Maps and Google Maps links (`mapLinks`). `toICS` also
writes repeating events.

`demo/index.html` shows every mode. Build, then serve the repository root
with any static server and open `/demo/`.

`playground/` is the same pickers with a [DialKit](https://github.com/joshpuckett/dialkit)
panel, for live changes to the `--tsukihi-*` tokens. Build, serve the
repository root and open `/playground/`. DialKit is a dev dependency only.

`site/` is the landing page on GitHub Pages. `./site/build.sh` builds it
into `_site/`, which any static server can serve.

## Development

Requires Node 26.15 or later (built-in Temporal) and Python 3 (for the prose check).

```sh
npm install
npm run ci          # everything below, in order
npm run check:deps  # fails if any runtime dependency sneaks in
npm run format:check # Biome: 4 spaces, 100 columns (`npm run format` fixes)
npm run tokens:check # src/component/tokens.ts matches the Paper export (`npm run tokens` regenerates)
npm run lint        # Tsukihi's own rules (scripts/lint.js), then Biome's limits
npm run lint:prose  # Markdown follows ASD-STE100 (vendored ste-lint.py)
npm run deadcode    # Knip: unused files, exports, types and dependencies
npm run dupes       # jscpd: copy-paste of 5+ lines and 40+ tokens
npm run typecheck   # core without the DOM, component with it, then tests
npm run test:zones  # the Node tests under five device time zones
npm run test:browser # the component in Chromium and WebKit (Playwright)
npm run build       # compiles src/ to dist/
npm run size        # gzipped size budget per part
```

The browser tests need the engines once: `npx playwright install chromium webkit`.
Where only Chromium is installed, set `TSUKIHI_BROWSERS=chromium`.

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
lint, pre-push runs `npm run ci`. GitHub Actions runs the same `npm run ci` on
every PR and on main, and releases from main
(`docs/decisions/0008-release-from-github.md`).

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
`npm run release -- --write` updates `package.json` and `CHANGELOG.md`.
Commit them in a PR. When that PR merges, the release workflow runs
`npm run ci` with Chromium and WebKit and stages the new version on npm.
Then it makes the tag and the GitHub release. Approve the version on npmjs.com
(Staged Packages, then Approve, with 2FA) to make it live. The repo keeps
no npm token: npm trusts the workflow (decision 0008).
