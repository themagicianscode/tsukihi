// Stop: before Claude reports a task done, the full `npm run ci` must pass on
// the current working tree. Skipped when nothing changed since the last green
// run (a hash of git HEAD plus the diff of tracked and untracked files).
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const input = JSON.parse(readFileSync(0, "utf8"));
const cwd = process.env.CLAUDE_PROJECT_DIR ?? process.cwd();
const git = (...a) => spawnSync("git", a, { cwd, encoding: "utf8" }).stdout ?? "";

const hash = createHash("sha256").update(git("rev-parse", "HEAD")).update(git("diff", "HEAD"));
// -z: NUL-separated, unquoted paths (non-ASCII, quotes and newlines survive).
for (const file of git("ls-files", "-z", "--others", "--exclude-standard")
    .split("\0")
    .filter(Boolean)) {
    hash.update(file).update(readFileSync(join(cwd, file)));
}
const state = hash.digest("hex");
const stamp = join(cwd, "node_modules", ".tsukihi-last-green-ci");
if (existsSync(stamp) && readFileSync(stamp, "utf8") === state) process.exit(0);

const run = spawnSync("npm", ["run", "--silent", "ci"], { cwd, encoding: "utf8" });
if (run.status === 0) {
    writeFileSync(stamp, state);
    process.exit(0);
}

const tail = (run.stdout + run.stderr).slice(-4000);
if (input.stop_hook_active) {
    // Already sent back once for this; don't loop forever. Tell the person instead.
    process.stdout.write(JSON.stringify({ systemMessage: `npm run ci still fails:\n${tail}` }));
    process.exit(0);
}
process.stderr.write(`npm run ci fails; fix it before reporting the task done:\n${tail}`);
process.exit(2);
