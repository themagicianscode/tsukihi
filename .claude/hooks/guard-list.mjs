// The guard files: the files that define what "passing" means. A change to
// one changes the law the rest of the code is checked against, so
// guard-files.mjs asks the person before any edit. Each entry says why.
//
// Known limit: the hook reads tool input and shell text. A script that builds
// a guarded path at run time (for example from string pieces) is not seen.
// Only file permissions outside the agent's control could stop that.

/** @type {readonly { path: string, why: string }[]} Regex sources, matched at a path segment start. */
export const GUARD_LIST = [
    {
        path: String.raw`scripts/`,
        why: "lint rules, size budget, zone runner, deps and hook checks",
    },
    { path: String.raw`test/fixtures/`, why: "pinned .ics, map link and API output" },
    { path: String.raw`tsconfig[\w.-]*\.json`, why: "type strictness" },
    { path: String.raw`vitest\.config\.ts`, why: "test guards (allowOnly, requireAssertions)" },
    { path: String.raw`package(?:-lock)?\.json`, why: "the ci script and exact dependencies" },
    { path: String.raw`\.npmrc`, why: "save-exact for dev dependencies" },
    { path: String.raw`\.claude/`, why: "these hooks, settings and rules" },
    { path: String.raw`CLAUDE\.md`, why: "the rules for agents" },
    { path: String.raw`AGENTS\.md`, why: "a symlink to CLAUDE.md for other agents" },
    { path: String.raw`src/core/brand\.ts`, why: "the only file allowed to cast" },
    { path: String.raw`biome\.json`, why: "format and the size and complexity limits" },
    { path: String.raw`\.githooks/`, why: "pre-commit, commit-msg and pre-push" },
    { path: String.raw`\.editorconfig`, why: "indentation and line endings" },
    { path: String.raw`design/`, why: "the token export from Paper; re-export it, never edit it" },
    { path: String.raw`knip\.json`, why: "the dead-code check" },
    { path: String.raw`\.jscpd\.json`, why: "the duplication check" },
    {
        path: String.raw`\.github/`,
        why: "the PR template, whose headings the PR body check requires",
    },
    { path: String.raw`stryker\.config\.json`, why: "the mutation score ratchet (break at 100%)" },
];
