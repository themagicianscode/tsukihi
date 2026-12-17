# 0001: No runtime dependencies

Decided: 2026-12. Checked by: `npm run check:deps`, lint rule `no-package-imports`.

Tsukihi replaces native date inputs, so it must be cheap to add to any page.
A dependency adds weight, update work and supply-chain risk. Dev dependencies
are fine: they never ship. Their versions are exact (`.npmrc` sets
`save-exact`), so every checkout runs the same tools.
