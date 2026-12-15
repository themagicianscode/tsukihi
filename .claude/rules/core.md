---

paths:

- "src/core/**/*.ts"

---

# Core

- The core is DOM-free and deterministic. Lint stops the clock, randomness
  and local getters. You also must not read the device zone or locale
  through other APIs. Pass them in.
- Wall times in a zone can be skipped or repeated (DST). Every conversion
  takes a `Disambiguation`, and the types make it required. Never add a default.
- New branded types get their checked constructor next to the type and
  their one unchecked cast in `src/core/brand.ts`.
- Exported functions and types keep `/** */` doc comments: they are the
  public API docs. `npm run api:check` shows every API change. Update the
  snapshot with `npm run api` only when the change is intended.
