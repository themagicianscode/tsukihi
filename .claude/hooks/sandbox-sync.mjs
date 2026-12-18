// Keeps sandbox.filesystem.denyWrite in .claude/settings.json equal to the
// guard list. Two layers guard those paths:
// - guard-files.mjs reads tool input and shell text and asks the person. It
//   can't see a path that a script builds at run time.
// - The Bash sandbox blocks writes at the OS level, however the path is built.
//   It doesn't cover the Edit and Write tools or git (excluded so that branch
//   switches work), and it covers only the paths at the repo root, not nested
//   copies. AGENTS.md is a symlink, so the sandbox may lock CLAUDE.md and not
//   the link itself.
// Known limit: cloud threads in a claude.ai project apply neither layer:
// https://code.claude.com/docs/en/claude-projects#what-threads-pick-up-from-your-repositories
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { selfTest } from "./bash-hook.mjs";
import { GUARD_LIST } from "./guard-list.mjs";

const WHERE = "in .claude/settings.json";

/** A guard path as a sandbox path: project-relative, no trailing slash. */
const toSandbox = (path) => `./${path.replace(/\/$/, "")}`;

/** Problems with `sandbox` against `guards`, each naming its fix. */
export function problems(sandbox, guards = GUARD_LIST) {
    const found = [];
    if (sandbox?.enabled !== true) found.push(`Set sandbox.enabled to true ${WHERE}.`);
    if (sandbox?.allowUnsandboxedCommands !== false) {
        found.push(`Set sandbox.allowUnsandboxedCommands to false ${WHERE}.`);
    }
    const actual = new Set(sandbox?.filesystem?.denyWrite ?? []);
    const expected = new Set(guards.map((guard) => toSandbox(guard.path)));
    for (const path of expected.difference(actual)) {
        found.push(`Add "${path}" to sandbox.filesystem.denyWrite ${WHERE}: it is a guard path.`);
    }
    for (const path of actual.difference(expected)) {
        found.push(
            `Remove "${path}" from sandbox.filesystem.denyWrite ${WHERE}, or add it to .claude/hooks/guard-list.mjs.`,
        );
    }
    return found;
}

/** Guard paths that don't exist. On Linux the sandbox can't deny a missing path. */
function missing(root) {
    return GUARD_LIST.filter((guard) => !existsSync(new URL(guard.path, root))).map(
        (guard) => `Create ${guard.path} or remove it from .claude/hooks/guard-list.mjs.`,
    );
}

/** Root files that look like guard files but aren't listed, e.g. a new tsconfig. */
function unlisted(root) {
    const listed = new Set(GUARD_LIST.map((guard) => guard.path));
    return readdirSync(root)
        .filter((name) => /^tsconfig[\w.-]*\.json$/.test(name) && !listed.has(name))
        .map((name) => `Add ${name} to .claude/hooks/guard-list.mjs: it sets type strictness.`);
}

const SAMPLE = [{ path: "scripts/" }, { path: "package.json" }];
const sandboxWith = (denyWrite, allowUnsandboxedCommands = false) => ({
    enabled: true,
    allowUnsandboxedCommands,
    filesystem: { denyWrite },
});
const CASES = [
    [sandboxWith(["./scripts", "./package.json"]), 0],
    [sandboxWith(["./package.json", "./scripts"]), 0],
    [sandboxWith(["./scripts/", "./package.json"]), 2],
    [sandboxWith(["./scripts"]), 1],
    [sandboxWith(["./scripts", "./package.json", "./src"]), 1],
    [sandboxWith(["./scripts", "./package.json"], true), 1],
    [undefined, 4],
];

if (process.argv[2] === "--self-test") {
    selfTest("sandbox-sync", CASES, (sandbox) => problems(sandbox, SAMPLE).length);
}
const root = new URL("../../", import.meta.url);
const settings = JSON.parse(readFileSync(new URL(".claude/settings.json", root), "utf8"));
const found = [...problems(settings.sandbox), ...missing(root), ...unlisted(root)];
for (const problem of found) console.error(problem);
if (found.length > 0) process.exit(1);
console.log(`sandbox-sync: denyWrite matches the ${GUARD_LIST.length} guard paths`);
