---

paths:

- "test/**/*.ts"

---

# Tests

- Tests run in five device time zones. A test that passes in only one is
  a bug.
- Prefer properties (fast-check) and oracles (Temporal, ical.js) over
  examples. Shared generators live in `test/core/arbitraries.ts`, shared
  helpers in `test/core/helpers.ts`.
- Fixture changes are deliberate: run `npx vitest run -u` only when the
  output change is intended, and say so in the PR.
- When you add tests, ask the person before `npm run test:count -- --raise`.
- After a Stryker run, check a survivor by hand before you write a test
  for it: some mutants can't change any result.
