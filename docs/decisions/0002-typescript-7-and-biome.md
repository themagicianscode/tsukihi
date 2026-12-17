# 0002: TypeScript 7 and Biome

Decided: 2026-12. Checked by: `npm run typecheck`, `biome.json`.

TypeScript 7 (the Go compiler) with the strictest settings checks the types.
typescript-eslint does not support TypeScript 7. So Biome does formatting and
the shape limits (file and function length, complexity, nesting).
`scripts/lint.js` holds the rules that are specific to Tsukihi.

We rejected Rust or Wasm for the core. Date math is small, so there is no
speed gain. The type safety that matters is at the API, and TypeScript already
gives it.
