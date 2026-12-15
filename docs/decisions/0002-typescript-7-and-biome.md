# 0002: TypeScript 7 and Biome

Decided: 2026-12. Checked by: `npm run typecheck`, `biome.json`.

TypeScript 7 (the Go compiler) with the strictest settings checks the types.
typescript-eslint does not support TypeScript 7, so Biome does formatting and
the shape limits (file and function length, complexity, nesting), and
`scripts/lint.js` holds the rules that are specific to Koyomi.

Rust or Wasm for the core was rejected: date math is small, so there is no
speed gain, and the type safety that matters is at the API, which TypeScript
already gives.
