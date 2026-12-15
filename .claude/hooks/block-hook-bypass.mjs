// PreToolUse: refuses shell commands that skip the git hooks. The pre-commit,
// commit-msg and pre-push hooks run the format check, lint, the commit message
// check and `npm run ci`; skipping them skips the gate. Matching is on the
// whole command text, so reordering flags doesn't get around it.
import { readFileSync } from "node:fs";

const BYPASSES = [
    // --no-verify on any git command (commit, push, merge, am, ...).
    /--no-verify\b/,
    // git commit -n, alone or in a flag group such as -an.
    /\bgit\b[^;&|\n]*\bcommit\b[^;&|\n]*\s-[a-zA-Z]*n[a-zA-Z]*(?=\s|$)/,
    // Pointing git at another hooks folder, or unsetting it. Reading it is fine.
    /core\.hooksPath(?![=\s]+(["']?)\.githooks\1(?=\s|$|[;&|)]))(?!\s*(?:$|[|;&>)\n]))/i,
    /--unset(?:-all)?\s+core\.hooksPath/i,
];

/** The reason to refuse `command`, or null when it keeps the hooks. */
function bypass(command) {
    return BYPASSES.some((pattern) => pattern.test(command))
        ? "This skips the git hooks, which run the format check, lint and npm run ci. Fix what the hook reports instead; if a hook is wrong, say so and ask the person."
        : null;
}

if (process.argv[2] === "--self-test") {
    const cases = [
        ["git commit --no-verify -m 'x'", true],
        ["git commit -m 'x' --no-verify", true],
        ["git push --no-verify origin main", true],
        ["git commit -n -m 'x'", true],
        ["git commit -anm 'x'", true],
        ["git -c core.hooksPath=/dev/null commit -m x", true],
        ["git config core.hooksPath /tmp/none", true],
        ["git config --unset core.hooksPath", true],
        ["git config core.hooksPath .githooks", false],
        ['git config core.hooksPath ".githooks" && echo ok', false],
        ["git -c core.hooksPath=.githooks/../missing commit -m x", true],
        ["git config core.hooksPath .githooks-disabled", true],
        ["git config core.hooksPath", false],
        ["git config --get core.hooksPath && echo ok", false],
        ["git commit -q -F - <<'EOF'\nfix: handle -n in text\nEOF", false],
        ["git commit -m 'x'", false],
        ["git push -u origin claude/x", false],
        ["git log -n 5", false],
        ["npm run ci", false],
    ];
    const failed = cases.filter(([command, expect]) => (bypass(command) !== null) !== expect);
    for (const [command, expect] of failed)
        console.error(
            `FAIL ${JSON.stringify(command)}: expected ${expect ? "refused" : "allowed"}`,
        );
    console.log(
        failed.length === 0
            ? `block-hook-bypass: ${cases.length} cases ok`
            : `${failed.length} failed`,
    );
    process.exit(failed.length === 0 ? 0 : 1);
}

const input = JSON.parse(readFileSync(0, "utf8"));
const reason = input.tool_name === "Bash" ? bypass(String(input.tool_input?.command ?? "")) : null;
if (reason !== null) {
    process.stdout.write(
        JSON.stringify({
            hookSpecificOutput: {
                hookEventName: "PreToolUse",
                permissionDecision: "deny",
                permissionDecisionReason: reason,
            },
        }),
    );
}
