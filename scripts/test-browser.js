// Runs the browser tests and leaves a report for test-count.js.
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { reportPath } from "./test-reports.js";

const vitest = fileURLToPath(new URL("../node_modules/vitest/vitest.mjs", import.meta.url));
const args = ["run", "--project", "browser", "--reporter=default", "--reporter=json"];
const result = spawnSync(
    process.execPath,
    [vitest, ...args, `--outputFile.json=${reportPath("browser")}`, ...process.argv.slice(2)],
    { stdio: "inherit" },
);
process.exit(result.status ?? 1);
