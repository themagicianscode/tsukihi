// Ratchet on the number of tests: the count may grow, never shrink, without
// the person's approval (the baseline is a guard file).
//   npm run test:count            fail if tests were removed
//   npm run test:count -- --raise record a higher count as the new baseline
import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const baselinePath = fileURLToPath(new URL("test-count.json", import.meta.url));
const root = fileURLToPath(new URL("..", import.meta.url));
const vitest = fileURLToPath(new URL("../node_modules/vitest/vitest.mjs", import.meta.url));

const run = spawnSync(process.execPath, [vitest, "list", "--json"], {
    cwd: root,
    encoding: "utf8",
});
if (run.status !== 0) fail(`vitest list failed:\n${run.stderr}`);
const count = JSON.parse(run.stdout).length;
const { tests: baseline } = JSON.parse(readFileSync(baselinePath, "utf8"));

if (count < baseline) {
    fail(
        `${count} tests, down from ${baseline}. Restore them, or ask the person to lower the baseline.`,
    );
}
if (process.argv[2] === "--raise" && count > baseline) {
    writeFileSync(baselinePath, `${JSON.stringify({ tests: count }, null, 4)}\n`);
}
console.log(`Tests: ${count} (baseline ${baseline}).`);

function fail(message) {
    console.error(message);
    process.exit(1);
}
