# 0004: .ics times in UTC for v1

Decided: 2026-12. Checked by: the fixtures in `test/fixtures/ics/` and the
ical.js oracle in `test/core/oracles.test.ts`.

Timed events are written as UTC stamps (`DTSTART:20261224T170000Z`). Every
calendar app reads them the same way, and no VTIMEZONE block is needed.
Repeating events use TZID with VTIMEZONE: see decision 0007.
