// Runs the Node test suite once per device time zone (the browser tests run
// once, in test:browser). The core never reads the
// device's zone, so results must be identical in all of them.
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { reportPath } from "./test-reports.js";

const ZONES = ["UTC", "Europe/Warsaw", "Asia/Kolkata", "Australia/Lord_Howe", "America/New_York"];
const vitest = fileURLToPath(new URL("../node_modules/vitest/vitest.mjs", import.meta.url));

// One report is enough for test-count.js: every zone runs the same tests.
const report = ["--reporter=json", `--outputFile.json=${reportPath("node")}`];

for (const [index, zone] of ZONES.entries()) {
    const result = spawnSync(
        process.execPath,
        [vitest, "run", "--project", "node", "--reporter=dot", ...(index === 0 ? report : [])],
        {
            env: { ...process.env, TZ: zone },
            stdio: ["ignore", "pipe", "inherit"],
            encoding: "utf8",
        },
    );
    const summary = result.stdout.split("\n").find((line) => line.includes("Tests")) ?? "";
    console.log(`TZ=${zone.padEnd(20)} ${summary.trim()}`);
    if (result.status !== 0) {
        console.error(result.stdout);
        process.exit(result.status ?? 1);
    }
}
