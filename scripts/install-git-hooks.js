// Points git at the repo's .githooks/ folder (pre-commit and pre-push), so the
// hooks are versioned with the code and need no extra package. Runs on
// `npm install` via the prepare script; does nothing outside a git checkout.
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";

const root = new URL("..", import.meta.url).pathname;
if (existsSync(`${root}.git`)) {
    const run = spawnSync("git", ["config", "core.hooksPath", ".githooks"], { cwd: root });
    if (run.status !== 0) process.exit(run.status ?? 1);
}
