// Shared parts of the PreToolUse hooks that read Bash commands.
import { readFileSync } from "node:fs";

/**
 * Runs `cases` ([input, expected] pairs) through `actual` and exits with
 * the result, for a hook's --self-test.
 */
export function selfTest(name, cases, actual) {
    const failed = cases.filter(([input, expect]) => actual(input) !== expect);
    for (const [input, expect] of failed)
        console.error(`FAIL ${JSON.stringify(input)}: expected ${expect}, got ${actual(input)}`);
    console.log(
        failed.length === 0 ? `${name}: ${cases.length} cases ok` : `${failed.length} failed`,
    );
    process.exit(failed.length === 0 ? 0 : 1);
}

/** Reads the hook input and denies the Bash command when `reasonFor` gives a reason. */
export function denyBash(reasonFor) {
    const input = JSON.parse(readFileSync(0, "utf8"));
    const reason =
        input.tool_name === "Bash"
            ? reasonFor(String(input.tool_input?.command ?? ""), input)
            : null;
    if (reason === null) return;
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
