---

paths:

- "src/component/**/*.ts"

---

# Component

- Paper is the source of truth for the design. A design change starts in
  Paper, by the person. Then re-export `design/paper-tokens.json`, run
  `npm run tokens` and open a PR.
- Build the UI from reusable components (DayCell, MonthGrid,
  CalendarHeader, ...), never one-off markup.
- Text inputs on touch devices are at least 16px
  (`font-size: max(16px, 1em)`) so iOS Safari doesn't zoom on focus. Never
  disable zoom.
- Behaviour follows `docs/picker-statechart.md`.
- UI PRs include screenshots (WebKit and Chromium, desktop and phone).
