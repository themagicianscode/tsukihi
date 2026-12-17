# 0006: Zones and dates through the built-in Temporal API

Decided: 2026-12-16. Replaces 0005. Issue: #25.

Safari 27.3 (14 December 2026) ships Temporal, and Chrome 144 and
Firefox 139 already did. Tsukihi supports Safari and iOS 27.3 and newer,
for security, so every target has Temporal.

- `src/core/zone.ts` and `src/core/date.ts` use `Temporal` directly. The
  public API did not change. The core got about 1.2 KB smaller.
- Node 26.15 LTS is the baseline, so tests run the same V8 Temporal as
  Chrome.
- The core still reads no clock: the `no-clock-in-core` lint rule bans
  `Temporal.Now`.
- `temporal-polyfill` stays as a dev dependency. It is a separate
  implementation, so the oracle tests in `test/core/oracles.test.ts` still
  compare two engines.
