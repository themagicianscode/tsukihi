// Runs the Node test suite once per device time zone (the browser tests run
// once, in test:browser). The core never reads the
// device's zone, so results must be identical in all of them.
// Every zone runs every test: lint can't catch each way to read the device
// zone, so any core function could be the one that does.
import { spawn } from "node:child_process";
import { availableParallelism } from "node:os";
import { fileURLToPath } from "node:url";
import { reportPath } from "./test-reports.js";

const ZONES = ["UTC", "Europe/Warsaw", "Asia/Kolkata", "Australia/Lord_Howe", "America/New_York"];
const vitest = fileURLToPath(new URL("../node_modules/vitest/vitest.mjs", import.meta.url));

// Zones run side by side: one run leaves cores idle while its slowest file
// finishes. Two at a time keeps the slow walks well inside their timeout.
const AT_ONCE = Math.min(2, availableParallelism());

// One zone writes the report for test-count.js: two writing it at once
// could leave it half written.
const reportArgs = (zone) =>
    zone === ZONES[0] ? ["--reporter=json", `--outputFile.json=${reportPath("node")}`] : [];

/** @param {string} zone */
function runIn(zone) {
    const args = [vitest, "run", "--project", "node", "--reporter=dot", ...reportArgs(zone)];
    const child = spawn(process.execPath, args, {
        env: { ...process.env, TZ: zone },
        stdio: ["ignore", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";
    child.stdout.setEncoding("utf8").on("data", (chunk) => (stdout += chunk));
    child.stderr.setEncoding("utf8").on("data", (chunk) => (stderr += chunk));
    return new Promise((resolve) =>
        child.on("close", (status) => resolve({ zone, status, stdout, stderr })),
    );
}

const pending = [...ZONES];
const results = [];
const worker = async () => {
    for (let zone = pending.shift(); zone; zone = pending.shift()) results.push(await runIn(zone));
};
await Promise.all(Array.from({ length: AT_ONCE }, worker));

let failed = 0;
for (const zone of ZONES) {
    const { status, stdout, stderr } = results.find((result) => result.zone === zone);
    const summary = stdout.split("\n").find((line) => line.includes("Tests")) ?? "";
    console.log(`TZ=${zone.padEnd(20)} ${summary.trim()}`);
    if (status !== 0) {
        console.error(stderr + stdout);
        failed = status ?? 1;
    }
}
process.exit(failed);
