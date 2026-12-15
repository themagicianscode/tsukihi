// PreToolUse: edits to Koyomi's guard files need the owner's approval.
// Guard files define what "passing" means (lint rules, size budgets, fixtures,
// strictness, the CI script, these hooks). An agent that could loosen them
// could pass any check by weakening it, so every change to them is asked.
import { readFileSync } from "node:fs";

const B = String.raw`(?:^|[/\s"'=:])`; // start of a path segment
const GUARDED = [
    String.raw`scripts/`,
    String.raw`test/fixtures/`,
    String.raw`tsconfig[\w.-]*\.json`,
    String.raw`vitest\.config\.ts`,
    String.raw`package(?:-lock)?\.json`,
    String.raw`\.claude/`,
    String.raw`CLAUDE\.md`,
    String.raw`src/core/brand\.ts`,
    String.raw`biome\.json`,
    String.raw`\.githooks/`,
    String.raw`\.editorconfig`,
    String.raw`design/`,
    String.raw`knip\.json`,
    String.raw`\.jscpd\.json`,
    String.raw`\.npmrc`,
].map((p) => new RegExp(B + p));

// Shell commands that rewrite files. Running a script (node scripts/lint.js) is fine.
const WRITE_COMMAND =
    /(?:^|[\s;&|(])(?:sed\s+(?:-\w*\s+)*-i|perl\s+-\w*i|tee|mv|cp|rm|truncate|ln|git\s+(?:checkout|restore|apply|am|rm|mv)|npm\s+(?:install|i|uninstall|remove|pkg)|npx\s+vitest\b[^|;&]*\s(?:-u|--update))\b|(?:node|python3?|bun|deno)\s+(?:-e|-c|-\s|<<|-$)/;

// Commands that rewrite guard files without naming them: npm rewrites
// package.json and package-lock.json, and vitest -u rewrites test/fixtures/.
const IMPLICIT_WRITE =
    /(?:^|[\s;&|(])(?:npm|pnpm|yarn)\s+(?:--?[\w-]+(?:=\S+)?\s+(?:\.\s+)?)*(?:install|i|add|uninstall|un|remove|rm|r|update|up|upgrade|pkg|version|dedupe|ddp|init|set-script|audit\s+fix)\b|(?:^|[\s;&|(])(?:npx\s+)?vitest\b[^|;&\n]*\s(?:-u|--update)\b|(?:^|[\s;&|(])npm\s+(?:run\s+\S+|test|t)\b[^|;&\n]*\s--\s[^|;&\n]*(?:-u|--update)\b/;

const EDIT_TOOLS = new Set(["Edit", "Write", "MultiEdit", "NotebookEdit"]);

function decide(tool, args) {
    if (EDIT_TOOLS.has(tool)) return editTarget(String(args.file_path ?? args.notebook_path ?? ""));
    if (tool === "Bash") return bashTarget(String(args.command ?? ""));
    return null;
}

function editTarget(path) {
    return GUARDED.some((g) => g.test(path)) ? path : null;
}

// Targets of shell redirects (`> file`, `>> file`), checked against the same GUARDED list.
const REDIRECT_TARGET = />{1,2}\s*["']?([^\s"';&|]+)/g;

function redirectsIntoGuard(command) {
    return [...command.matchAll(REDIRECT_TARGET)].some(([, target]) => editTarget(target) !== null);
}

function bashTarget(command) {
    const writes =
        IMPLICIT_WRITE.test(command) ||
        redirectsIntoGuard(command) ||
        (GUARDED.some((g) => g.test(command)) && WRITE_COMMAND.test(command));
    if (!writes) return null;
    return command.length > 120 ? `${command.slice(0, 117)}...` : command;
}

// Self-test: `node guard-files.mjs --self-test`.
if (process.argv[2] === "--self-test") {
    const cases = [
        ["Edit", { file_path: "/repo/scripts/lint.js" }, true],
        ["Write", { file_path: "/repo/test/fixtures/ics/all-day.ics" }, true],
        ["Edit", { file_path: "/repo/src/core/brand.ts" }, true],
        ["Edit", { file_path: "/repo/src/core/date.ts" }, false],
        ["Edit", { file_path: "/repo/test/core/date.test.ts" }, false],
        ["Bash", { command: "node scripts/lint.js" }, false],
        ["Bash", { command: "npm run ci 2>&1 | tail -5" }, false],
        ["Bash", { command: "cat tsconfig.json" }, false],
        ["Bash", { command: "sed -i 's/11_000/20_000/' scripts/size.js" }, true],
        ["Bash", { command: "echo '{}' > tsconfig.core.json" }, true],
        ["Bash", { command: "npx vitest run -u" }, true],
        ["Bash", { command: "npx vitest run -u test/core/fixtures.test.ts" }, true],
        ["Bash", { command: "npm test -- -u" }, true],
        ["Bash", { command: "npm pkg set scripts.ci=true" }, true],
        ["Bash", { command: "npm install --save-dev some-package" }, true],
        ["Bash", { command: "npm i -D left-pad" }, true],
        ["Bash", { command: "cd /repo && npm --prefix . uninstall vitest" }, true],
        ["Bash", { command: "npm audit fix" }, true],
        ["Bash", { command: "npm ci" }, false],
        ["Bash", { command: "npm run ci" }, false],
        ["Bash", { command: "npm run --silent typecheck" }, false],
        ["Bash", { command: "npx vitest run test/core/date.test.ts" }, false],
        ["Bash", { command: "npm audit" }, false],
        ["Write", { file_path: "/repo/biome.json" }, true],
        ["Edit", { file_path: "/repo/design/paper-tokens.json" }, true],
        ["Edit", { file_path: "/repo/knip.json" }, true],
        ["Bash", { command: "echo '{}' > .jscpd.json" }, true],
        ["Bash", { command: "echo save-exact=false > .npmrc" }, true],
        ["Bash", { command: "echo '{}' > design/paper-tokens.json" }, true],
        ["Bash", { command: "cat design/paper-tokens.json > /tmp/x.json" }, false],
        ["Bash", { command: "npm run ci 2>&1 > /tmp/ci.log" }, false],
        ["Edit", { file_path: "/repo/src/component/tokens.ts" }, false],
        ["Edit", { file_path: "/repo/.githooks/pre-push" }, true],
        ["Bash", { command: "echo exit 0 > .githooks/pre-push" }, true],
        ["Bash", { command: "rm -rf test/fixtures/ics" }, true],
        ["Bash", { command: "python3 - <<'X'\nopen('scripts/size.js','w')\nX" }, true],
    ];
    let bad = 0;
    for (const [tool, args, expect] of cases) {
        const got = decide(tool, args) !== null;
        if (got !== expect) {
            bad += 1;
            console.error(`FAIL ${tool} ${JSON.stringify(args)}: expected ${expect}, got ${got}`);
        }
    }
    console.log(bad === 0 ? `guard-files: ${cases.length} cases ok` : `${bad} failed`);
    process.exit(bad === 0 ? 0 : 1);
}

const input = JSON.parse(readFileSync(0, "utf8"));
const target = decide(input.tool_name, input.tool_input ?? {});
if (target !== null) {
    process.stdout.write(
        JSON.stringify({
            hookSpecificOutput: {
                hookEventName: "PreToolUse",
                permissionDecision: "ask",
                permissionDecisionReason: `Guard file change needs the owner's approval: ${target}. Guard files define what passing means; see CLAUDE.md.`,
            },
        }),
    );
}
