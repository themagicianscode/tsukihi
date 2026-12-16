# 0005: Zones through Intl, not Temporal

Replaced by 0006 on 2026-12-16: Safari 27.3 ships Temporal.

Decided: 2026-12. Checked by: lint rule `no-temporal` and the Temporal oracle in
`test/core/oracles.test.ts` checks the results.

Safari has no Temporal, and a polyfill would be a runtime dependency. The
core does zone math with `Intl.DateTimeFormat` in `src/core/zone.ts`. Tests
compare it with temporal-polyfill, a dev dependency, in every disambiguation
mode and around real transitions.
