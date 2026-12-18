// Ratchet on the number of tests: the count may grow, never shrink, without
// the person's approval (the baseline is a guard file).
//   npm run test:count            fail if tests were removed
//   npm run test:count -- --raise record a higher count as the new baseline
// Run test:zones and test:browser first, as `npm run ci` does.
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { reportPath } from "./test-reports.js";

const baselinePath = fileURLToPath(new URL("test-count.json", import.meta.url));

// Count passing cases from the real runs: `vitest list` reports an it.each
// table once, so rows could be deleted unnoticed. Skipped and todo tests
// don't count. Running the suite again here would put both browsers on the
// CPU beside the Node tests, and slow tests then time out (PR #59).
const count = ["node", "browser"].map(passedIn).reduce((sum, passed) => sum + passed, 0);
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

/** Passing tests in a project's report. Deletes the report, so a later count can't reuse it. */
function passedIn(project) {
    const path = reportPath(project);
    if (!existsSync(path))
        fail(`No ${project} test report. Run npm run test:zones and npm run test:browser first.`);
    const report = JSON.parse(readFileSync(path, "utf8"));
    rmSync(path);
    if (!report.success) fail(`The ${project} tests failed. Fix them, then run them again.`);
    return report.numPassedTests;
}

function fail(message) {
    console.error(message);
    process.exit(1);
}
