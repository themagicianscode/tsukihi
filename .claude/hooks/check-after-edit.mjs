// PostToolUse: after an edit to TypeScript in src/ or test/, run the fast
// checks (lint + typecheck, about 2 seconds) and show any failure to Claude
// right away, instead of at the end of the task.
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";

const input = JSON.parse(readFileSync(0, "utf8"));
const path = String(input.tool_input?.file_path ?? "");
if (!/(^|\/)(src|test)\/.*\.ts$/.test(path)) process.exit(0);

const cwd = process.env.CLAUDE_PROJECT_DIR ?? process.cwd();
// Format the edited file first, so formatting never shows up as a failure later.
spawnSync("npx", ["--no-install", "biome", "format", "--write", path], { cwd, encoding: "utf8" });
for (const script of ["lint", "typecheck"]) {
    const run = spawnSync("npm", ["run", "--silent", script], { cwd, encoding: "utf8" });
    if (run.status !== 0) {
        process.stderr.write(
            `npm run ${script} failed after editing ${path}:\n${(run.stdout + run.stderr).slice(-4000)}`,
        );
        process.exit(2); // PostToolUse: exit 2 shows stderr to Claude; the edit itself stands.
    }
}
