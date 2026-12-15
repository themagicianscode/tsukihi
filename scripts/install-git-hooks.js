// Points git at the repo's .githooks/ folder (pre-commit, commit-msg and pre-push), so the
// hooks are versioned with the code and need no extra package. Runs on
// `npm install` via the prepare script; does nothing outside a git checkout.
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
if (existsSync(join(root, ".git"))) {
    const run = spawnSync("git", ["config", "core.hooksPath", ".githooks"], { cwd: root });
    if (run.status !== 0) process.exit(run.status ?? 1);
}
