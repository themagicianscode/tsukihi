// The guard files: the files that define what "passing" means. A change to
// one changes the law the rest of the code is checked against, so
// guard-files.mjs asks the person before any edit. Each entry says why.
//
// Paths are literal and relative to the repo root; a trailing "/" marks a
// folder. They stay literal because the Bash sandbox in .claude/settings.json
// takes only literal paths on Linux, and sandbox-sync.mjs checks that its
// denyWrite list equals this one. sandbox-sync.mjs says what each layer covers.

/** @type {readonly { path: string, why: string }[]} The hook also matches each path nested in a folder. */
export const GUARD_LIST = [
    {
        path: "scripts/",
        why: "lint rules, size budget, zone runner, deps and hook checks",
    },
    { path: "test/fixtures/", why: "pinned .ics, map link and API output" },
    { path: "tsconfig.json", why: "type strictness" },
    { path: "tsconfig.base.json", why: "type strictness" },
    { path: "tsconfig.core.json", why: "type strictness" },
    { path: "tsconfig.component.json", why: "type strictness" },
    { path: "vitest.config.ts", why: "test guards (allowOnly, requireAssertions)" },
    { path: "package.json", why: "the ci script and exact dependencies" },
    { path: "package-lock.json", why: "exact dependencies" },
    { path: ".npmrc", why: "save-exact for dev dependencies" },
    { path: ".claude/", why: "these hooks, settings and rules" },
    { path: "CLAUDE.md", why: "the rules for agents" },
    { path: "AGENTS.md", why: "a symlink to CLAUDE.md for other agents" },
    { path: "src/core/brand.ts", why: "the only file allowed to cast" },
    { path: "biome.json", why: "format and the size and complexity limits" },
    { path: ".githooks/", why: "pre-commit, commit-msg and pre-push" },
    { path: ".editorconfig", why: "indentation and line endings" },
    { path: "design/", why: "the token export from Paper; re-export it, never edit it" },
    { path: "knip.json", why: "the dead-code check" },
    { path: ".jscpd.json", why: "the duplication check" },
    {
        path: ".github/",
        why: "the PR template, whose headings the PR body check requires",
    },
    { path: "stryker.config.json", why: "the mutation score ratchet (break at 100%)" },
];
