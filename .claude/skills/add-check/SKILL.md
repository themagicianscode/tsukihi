---

name: add-check
description: Turn a mistake that came back into an automated check in Tsukihi. Use when a review finding, a bug or a correction repeats, or the person says "this again".
---

# Add a check for a repeated mistake

Stop the mistake at the highest layer that can stop it for good.

1. Name the mistake in one sentence, and find one real example of it.
2. Pick the layer, highest first:
    - Types: make the wrong value impossible to build (a brand, a
      required parameter, a narrower union).
    - Lint rule in `scripts/lint-rules.js`: a text pattern with `why` and a
      `fix` that names the file or function to use instead. Add `bad` and
      `good` samples to `scripts/lint-samples.js`. The self-test runs them.
    - Test: a property or an oracle in `test/`, when the mistake is in
      behaviour, not in text.
    - Hook in `.claude/hooks/`, with self-test cases, when the mistake is an
      agent action, not code.
    - Prose in `.claude/rules/`, last, only for judgment no check can make.
3. Prove the check: it fails on the real example and passes on the fixed
   code. Show both results.
4. If existing code breaks the new check, fix it in the same PR. If there
   are too many hits to fix now, ask the person about a ratchet.
5. Most of these files are guard files. Ask the person with a card that
   shows the exact rule before you edit them.
6. Run `/finish`.
