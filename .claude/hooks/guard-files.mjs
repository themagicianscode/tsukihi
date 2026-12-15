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
].map((p) => new RegExp(B + p));

// Shell commands that rewrite files. Running a script (node scripts/lint.js) is fine.
const WRITE_COMMAND = /(?:^|[\s;&|(])(?:sed\s+(?:-\w*\s+)*-i|perl\s+-\w*i|tee|mv|cp|rm|truncate|ln|git\s+(?:checkout|restore|apply|am|rm|mv)|npm\s+(?:install|i|uninstall|remove|pkg)|npx\s+vitest\b[^|;&]*\s(?:-u|--update))\b|(?:node|python3?|bun|deno)\s+(?:-e|-c|-\s|<<|-$)|>{1,2}\s*["']?[\w./-]*(?:scripts\/|fixtures\/|tsconfig|vitest\.config|package|\.claude\/|CLAUDE\.md|brand\.ts)/;

function decide(tool, args) {
  if (tool === "Edit" || tool === "Write" || tool === "MultiEdit" || tool === "NotebookEdit") {
    const path = String(args.file_path ?? args.notebook_path ?? "");
    return GUARDED.some((g) => g.test(path)) ? path : null;
  }
  if (tool === "Bash") {
    const command = String(args.command ?? "");
    if (!GUARDED.some((g) => g.test(command)) || !WRITE_COMMAND.test(command)) return null;
    return command.length > 120 ? `${command.slice(0, 117)}...` : command;
  }
  return null;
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
    ["Bash", { command: "npx vitest run -u" }, false],
    ["Bash", { command: "npx vitest run -u test/core/fixtures.test.ts" }, false],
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
